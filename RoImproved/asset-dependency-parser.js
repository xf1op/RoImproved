'use strict';

(() => {
  const MAX_MODEL_BYTES = 20 * 1024 * 1024;
  const MAX_CHUNK_BYTES = 24 * 1024 * 1024;
  const ID_PATTERN = /(?:rbxassetid:\/\/|rbxasset:\/\/\/|(?:^|[?&\s])id=)(\d{1,20})/gi;

  function dependencyType(propertyName) {
    const name = String(propertyName || '').toLowerCase();
    if (/mesh/.test(name)) return 'Mesh';
    if (/texture|image|decal|graphic/.test(name)) return 'Texture';
    if (/sound|audio/.test(name)) return 'Sound';
    if (/animation/.test(name)) return 'Animation';
    if (/particle|effect|beam|trail/.test(name)) return 'Effects';
    if (/script|source|bytecode/.test(name)) return 'Script';
    if (/model/.test(name)) return 'Model';
    return 'Other';
  }

  function collectReferences(value, propertyName, className, found, seen) {
    if (typeof value !== 'string' || !value) return;
    ID_PATTERN.lastIndex = 0;
    let match;
    while ((match = ID_PATTERN.exec(value)) !== null) {
      const id = match[1];
      if (!/^[1-9]\d{0,19}$/.test(id) || !Number.isSafeInteger(Number(id)) || seen.has(id)) continue;
      seen.add(id);
      found.push({
        assetId: id,
        assetType: dependencyType(propertyName),
        source: String(className || '')
      });
    }
  }

  function parseXml(text) {
    const found = [];
    const seen = new Set();
    const propertiesBlocks = text.matchAll(/<Properties\b[^>]*>([\s\S]*?)<\/Properties>/gi);
    for (const block of propertiesBlocks) {
      const propertyPattern = /<([A-Za-z][\w:.-]*)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
      let property;
      while ((property = propertyPattern.exec(block[1])) !== null) {
        const name = property[2].match(/\bname\s*=\s*["']([^"']+)["']/i)?.[1] || '';
        collectReferences(property[3], name, '', found, seen);
      }
    }
    return found;
  }

  class Reader {
    constructor(bytes) {
      this.bytes = bytes;
      this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      this.offset = 0;
    }
    ensure(count) {
      if (!Number.isSafeInteger(count) || count < 0 || this.offset + count > this.bytes.length) {
        throw new Error('Invalid or truncated Roblox model data.');
      }
    }
    skip(count) {
      this.ensure(count);
      this.offset += count;
    }
    readUInt8() {
      this.ensure(1);
      return this.view.getUint8(this.offset++);
    }
    readUInt32() {
      this.ensure(4);
      const value = this.view.getUint32(this.offset, true);
      this.offset += 4;
      return value;
    }
    readBytes(count) {
      this.ensure(count);
      const value = this.bytes.subarray(this.offset, this.offset + count);
      this.offset += count;
      return value;
    }
    readString(count) {
      return new TextDecoder().decode(this.readBytes(count));
    }
    readInterleavedUInt32Array(count) {
      if (count > 1000000) throw new Error('Roblox model contains too many instances.');
      const raw = this.readBytes(count * 4);
      const values = new Array(count);
      for (let i = 0; i < count; i++) {
        values[i] = (
          (raw[i] << 24) |
          (raw[i + count] << 16) |
          (raw[i + count * 2] << 8) |
          raw[i + count * 3]
        ) >>> 0;
      }
      return values;
    }
    readInterleavedInt32Array(count) {
      return this.readInterleavedUInt32Array(count).map(value => (value >>> 1) ^ -(value & 1));
    }
  }

  function decompressLz4(input, outputSize) {
    if (outputSize > MAX_CHUNK_BYTES) throw new Error('Roblox model chunk is too large.');
    const output = new Uint8Array(outputSize);
    let source = 0;
    let target = 0;

    while (source < input.length) {
      const token = input[source++];
      let literalLength = token >>> 4;
      if (literalLength === 15) {
        let next;
        do {
          if (source >= input.length) throw new Error('Invalid LZ4 model chunk.');
          next = input[source++];
          literalLength += next;
        } while (next === 255);
      }
      if (source + literalLength > input.length || target + literalLength > output.length) {
        throw new Error('Invalid LZ4 model chunk.');
      }
      output.set(input.subarray(source, source + literalLength), target);
      source += literalLength;
      target += literalLength;
      if (source === input.length) break;

      if (source + 2 > input.length) throw new Error('Invalid LZ4 model chunk.');
      const distance = input[source] | (input[source + 1] << 8);
      source += 2;
      if (!distance || distance > target) throw new Error('Invalid LZ4 model back-reference.');

      let matchLength = (token & 15) + 4;
      if ((token & 15) === 15) {
        let next;
        do {
          if (source >= input.length) throw new Error('Invalid LZ4 model chunk.');
          next = input[source++];
          matchLength += next;
        } while (next === 255);
      }
      if (target + matchLength > output.length) throw new Error('Invalid LZ4 model chunk.');
      for (let i = 0; i < matchLength; i++) {
        output[target] = output[target - distance];
        target++;
      }
    }

    if (target !== output.length) throw new Error('Roblox model chunk length did not match.');
    return output;
  }

  function decodeChunk(compressed, outputSize) {
    if (outputSize > MAX_CHUNK_BYTES) throw new Error('Roblox model chunk is too large.');
    if (compressed.length === outputSize) return compressed;
    if (compressed.length >= 4 &&
        compressed[0] === 0x28 && compressed[1] === 0xb5 &&
        compressed[2] === 0x2f && compressed[3] === 0xfd) {
      if (!self.RoImprFzstd?.decompress) throw new Error('Zstandard decoder is unavailable.');
      const output = self.RoImprFzstd.decompress(compressed);
      if (output.length !== outputSize) throw new Error('Roblox model Zstandard chunk length did not match.');
      return output;
    }
    return decompressLz4(compressed, outputSize);
  }

  function parseBinary(buffer) {
    const bytes = new Uint8Array(buffer);
    const header = new Reader(bytes);
    if (header.readString(8) !== '<roblox!') throw new Error('Unsupported Roblox model format.');
    header.skip(8);
    header.readUInt32();
    header.readUInt32();
    header.skip(8);

    const chunks = [];
    while (header.offset + 4 <= bytes.length) {
      const type = header.readString(4);
      if (type === 'END\u0000') break;
      const compressedSize = header.readUInt32();
      const decompressedSize = header.readUInt32();
      header.skip(4);
      if (compressedSize > MAX_MODEL_BYTES || decompressedSize > MAX_CHUNK_BYTES) {
        throw new Error('Roblox model exceeds the dependency scan size limit.');
      }
      const payload = header.readBytes(compressedSize || decompressedSize);
      const data = compressedSize ? decodeChunk(payload, decompressedSize) : payload;
      chunks.push({ type, data });
    }

    const classes = new Map();
    const sharedStrings = [];

    for (const chunk of chunks) {
      const reader = new Reader(chunk.data);
      if (chunk.type === 'SSTR') {
        reader.readUInt32();
        const count = reader.readUInt32();
        if (count > 100000) throw new Error('Roblox model contains too many shared strings.');
        for (let i = 0; i < count; i++) {
          reader.skip(16);
          sharedStrings.push(reader.readString(reader.readUInt32()));
        }
      } else if (chunk.type === 'INST') {
        const classId = reader.readUInt32();
        const className = reader.readString(reader.readUInt32());
        reader.readUInt8();
        const count = reader.readUInt32();
        const deltas = reader.readInterleavedInt32Array(count);
        let id = 0;
        for (const delta of deltas) id += delta;
        classes.set(classId, { className, count });
      }
    }

    const found = [];
    const seen = new Set();

    for (const chunk of chunks) {
      if (chunk.type !== 'PROP') continue;
      const reader = new Reader(chunk.data);
      const classId = reader.readUInt32();
      const propertyName = reader.readString(reader.readUInt32());
      const propertyType = reader.readUInt8();
      const classInfo = classes.get(classId);
      if (!classInfo) continue;
      const count = classInfo.count;

      if (propertyType === 0x01) {
        for (let i = 0; i < count; i++) {
          const value = reader.readString(reader.readUInt32());
          collectReferences(value, propertyName, classInfo.className, found, seen);
        }
      } else if (propertyType === 0x22) {
        const sourceTypes = reader.readInterleavedInt32Array(count);
        const uriCount = reader.readUInt32();
        if (uriCount > 100000) throw new Error('Roblox model contains too many content references.');
        const uris = [];
        for (let i = 0; i < uriCount; i++) uris.push(reader.readString(reader.readUInt32()));
        const objectCount = reader.readUInt32();
        reader.skip(objectCount * 4);
        const externalCount = reader.readUInt32();
        reader.skip(externalCount * 4);
        let uriIndex = 0;
        for (let i = 0; i < count; i++) {
          const value = sourceTypes[i] === 1 ? uris[uriIndex++] : '';
          collectReferences(value, propertyName, classInfo.className, found, seen);
        }
      } else if (propertyType === 0x1c) {
        const indexes = reader.readInterleavedUInt32Array(count);
        for (const index of indexes) {
          collectReferences(sharedStrings[index] || '', propertyName, classInfo.className, found, seen);
        }
      }
    }

    return found;
  }

  function parse(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 8 || buffer.byteLength > MAX_MODEL_BYTES) {
      throw new Error('Roblox model file is empty or too large.');
    }
    const bytes = new Uint8Array(buffer);
    const prefix = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 256)));
    if (prefix.startsWith('<roblox') || prefix.startsWith('\uFEFF<roblox')) {
      const text = new TextDecoder().decode(bytes);
      return parseXml(text);
    }
    if (prefix.startsWith('<roblox!')) return parseBinary(buffer);
    throw new Error('Roblox returned an unsupported asset file format.');
  }

  self.RoImprAssetDependencyParser = { parse };
})();
