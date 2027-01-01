'use strict';

(() => {
  const MAX_MODEL_BYTES = 20 * 1024 * 1024;
  const MAX_DECODED_MODEL_BYTES = 40 * 1024 * 1024;
  const MAX_CHUNK_BYTES = 24 * 1024 * 1024;
  const ID_PATTERN = /(?:rbxassetid:\/\/|rbxasset:\/\/\/|id=)(\d{1,20})/gi;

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

  class ForwardBitReader {
    constructor(bytes, offset = 0) {
      this.bytes = bytes;
      this.position = offset * 8;
    }
    read(count) {
      if (!Number.isInteger(count) || count < 0 || count > 32) {
        throw new Error('Invalid Zstandard bit count.');
      }
      if (this.position + count > this.bytes.length * 8) {
        throw new Error('Truncated Zstandard entropy table.');
      }
      let value = 0;
      for (let i = 0; i < count; i++) {
        const bit = (this.bytes[this.position >>> 3] >>> (this.position & 7)) & 1;
        value += bit * (2 ** i);
        this.position++;
      }
      return value;
    }
    get consumedBytes() {
      return Math.ceil(this.position / 8);
    }
  }

  class ReverseBitReader {
    constructor(bytes) {
      if (!bytes.length || bytes[bytes.length - 1] === 0) {
        throw new Error('Invalid Zstandard reverse bitstream terminator.');
      }
      this.bytes = bytes;
      const last = bytes[bytes.length - 1];
      let marker = 7;
      while (((last >>> marker) & 1) === 0) marker--;
      this.position = (bytes.length - 1) * 8 + marker - 1;
    }
    read(count) {
      if (!Number.isInteger(count) || count < 0 || count > 32 || this.position - count + 1 < 0) {
        throw new Error('Truncated Zstandard reverse bitstream.');
      }
      let value = 0;
      for (let i = 0; i < count; i++) {
        const bit = (this.bytes[this.position >>> 3] >>> (this.position & 7)) & 1;
        value += bit * (2 ** i);
        this.position--;
      }
      return value;
    }
    readPadded(count) {
      if (!Number.isInteger(count) || count < 0 || count > 32) {
        throw new Error('Invalid Zstandard bit count.');
      }
      const available = Math.min(count, Math.max(0, this.remaining));
      return this.read(available);
    }
    get remaining() {
      return this.position + 1;
    }
  }

  function floorLog2(value) {
    let result = -1;
    while (value > 0) {
      value = Math.floor(value / 2);
      result++;
    }
    return result;
  }

  function parseFseDescription(bytes, offset, maximumAccuracyLog, maximumSymbol) {
    const bits = new ForwardBitReader(bytes, offset);
    const tableLog = bits.read(4) + 5;
    if (tableLog > maximumAccuracyLog) {
      throw new Error('Zstandard FSE accuracy exceeds the supported limit.');
    }

    const tableSize = 2 ** tableLog;
    let remaining = tableSize + 1;
    let threshold = tableSize;
    let bitCount = tableLog + 1;
    let symbol = 0;
    const normalized = [];

    while (remaining > 1) {
      if (symbol > maximumSymbol) {
        throw new Error('Zstandard FSE symbol distribution is too large.');
      }

      const maximum = (2 * threshold - 1) - remaining;
      let probability = bits.read(bitCount - 1);
      if (probability >= maximum) {
        probability += bits.read(1) * ((2 ** (bitCount - 1)) - maximum);
      }
      probability--;

      if (Math.abs(probability) > tableSize) {
        throw new Error('Invalid Zstandard FSE probability.');
      }
      normalized[symbol] = probability;
      remaining -= Math.abs(probability);
      if (remaining < 1) throw new Error('Invalid Zstandard FSE probability total.');
      symbol++;

      if (probability === 0) {
        let repeatedZeros = 0;
        let repeat;
        do {
          repeat = bits.read(2);
          repeatedZeros += repeat;
        } while (repeat === 3);
        symbol += repeatedZeros;
      }

      while (remaining < threshold) {
        bitCount--;
        threshold = Math.floor(threshold / 2);
      }
    }

    if (remaining !== 1 || symbol > maximumSymbol) {
      throw new Error('Incomplete Zstandard FSE probability distribution.');
    }
    return {
      table: buildFseTable(normalized, tableLog),
      bytesRead: bits.consumedBytes - offset
    };
  }

  function buildFseTable(normalized, tableLog) {
    const size = 2 ** tableLog;
    const mask = size - 1;
    const symbols = new Array(size);
    const nextState = [];
    let highThreshold = size - 1;

    for (let symbol = 0; symbol < normalized.length; symbol++) {
      const count = normalized[symbol] || 0;
      if (count === -1) {
        symbols[highThreshold--] = symbol;
        nextState[symbol] = 1;
      } else if (count > 0) {
        nextState[symbol] = count;
      }
    }

    const step = (size >>> 1) + (size >>> 3) + 3;
    let position = 0;

    for (let symbol = 0; symbol < normalized.length; symbol++) {
      const count = normalized[symbol] || 0;
      for (let i = 0; i < count; i++) {
        if (position > highThreshold) {
          do {
            position = (position + step) & mask;
          } while (position > highThreshold);
        }
        symbols[position] = symbol;
        position = (position + step) & mask;
      }
    }

    if (position !== 0) {
      throw new Error('Could not construct the Zstandard FSE table.');
    }
    for (let i = 0; i < symbols.length; i++) {
      if (symbols[i] === undefined) throw new Error('Could not construct the Zstandard FSE table.');
    }

    const entries = new Array(size);
    for (let state = 0; state < size; state++) {
      const symbol = symbols[state];
      const next = nextState[symbol]++;
      const bits = tableLog - floorLog2(next);
      entries[state] = {
        symbol,
        bits,
        baseline: (next * (2 ** bits)) - size
      };
    }

    return { log: tableLog, entries };
  }

  function makeRleFseTable(symbol) {
    return {
      log: 0,
      entries: [{ symbol, bits: 0, baseline: 0 }]
    };
  }

  function decodeFseInterleaved(table, stream, maximumOutput) {
    const bits = new ReverseBitReader(stream);
    let state1 = bits.read(table.log);
    let state2 = bits.read(table.log);
    const output = [];

    while (bits.remaining > 0 && output.length < maximumOutput - 2) {
      const first = table.entries[state1];
      output.push(first.symbol);
      const firstOverflow = bits.remaining < first.bits;
      state1 = first.baseline + bits.readPadded(first.bits);
      if (firstOverflow) break;

      const second = table.entries[state2];
      output.push(second.symbol);
      const secondOverflow = bits.remaining < second.bits;
      state2 = second.baseline + bits.readPadded(second.bits);
      if (secondOverflow) break;
    }

    if (bits.remaining !== 0 || output.length + 2 > maximumOutput) {
      throw new Error('Zstandard Huffman weight stream exceeds its maximum decoded size.');
    }
    output.push(table.entries[state1].symbol, table.entries[state2].symbol);
    if (!output.length) throw new Error('Empty Zstandard Huffman weight stream.');
    return output;
  }

  function buildHuffmanTree(weights) {
    if (!weights.length || weights.length > 255) {
      throw new Error('Invalid Zstandard Huffman alphabet size.');
    }

    let total = 0;
    for (const weight of weights) {
      if (!Number.isInteger(weight) || weight < 0 || weight > 11) {
        throw new Error('Invalid Zstandard Huffman weight.');
      }
      if (weight) total += 2 ** (weight - 1);
    }
    if (!total) throw new Error('Empty Zstandard Huffman tree.');

    const maximumBits = Math.ceil(Math.log2(total));
    const remaining = (2 ** maximumBits) - total;
    const finalWeight = floorLog2(remaining) + 1;
    if (!Number.isInteger(finalWeight) || finalWeight < 1 || finalWeight > maximumBits) {
      throw new Error('Invalid final Zstandard Huffman weight.');
    }
    weights = weights.concat(finalWeight);

    const codesByLength = new Array(maximumBits + 1);
    for (let i = 0; i <= maximumBits; i++) codesByLength[i] = Object.create(null);

    let code = 0;
    let previousLength = maximumBits;
    for (let weight = 1; weight <= maximumBits; weight++) {
      const length = maximumBits + 1 - weight;
      if (length < previousLength) {
        code = Math.floor(code / (2 ** (previousLength - length)));
      }
      for (let symbol = 0; symbol < weights.length; symbol++) {
        if (weights[symbol] !== weight) continue;
        codesByLength[length][code] = symbol;
        code++;
        previousLength = length;
      }
    }

    return { maximumBits, codesByLength };
  }

  function decodeHuffmanStream(stream, outputSize, tree) {
    if (outputSize > MAX_CHUNK_BYTES) throw new Error('Zstandard literal stream is too large.');
    const bits = new ReverseBitReader(stream);
    const output = new Uint8Array(outputSize);

    for (let i = 0; i < outputSize; i++) {
      let code = 0;
      let symbol = -1;
      for (let length = 1; length <= tree.maximumBits; length++) {
        code = (code * 2) + bits.read(1);
        const found = tree.codesByLength[length][code];
        if (found !== undefined) {
          symbol = found;
          break;
        }
      }
      if (symbol < 0) throw new Error('Invalid Zstandard Huffman code.');
      output[i] = symbol;
    }

    if (bits.remaining !== 0) {
      throw new Error('Zstandard Huffman stream was not fully consumed.');
    }
    return output;
  }

  function parseHuffmanTree(bytes, offset) {
    if (offset >= bytes.length) throw new Error('Missing Zstandard Huffman tree.');
    const header = bytes[offset++];
    let weights = [];

    if (header >= 128) {
      const count = header - 127;
      const byteCount = Math.ceil(count / 2);
      if (offset + byteCount > bytes.length) {
        throw new Error('Truncated Zstandard Huffman tree.');
      }
      for (let i = 0; i < count; i++) {
        const value = bytes[offset + (i >>> 1)];
        weights.push((i & 1) === 0 ? value >>> 4 : value & 15);
      }
      offset += byteCount;
    } else {
      const compressedSize = header;
      const end = offset + compressedSize;
      if (compressedSize < 2 || end > bytes.length) {
        throw new Error('Invalid compressed Zstandard Huffman tree.');
      }
      const description = parseFseDescription(bytes, offset, 6, 255);
      const streamStart = offset + description.bytesRead;
      if (streamStart > end) throw new Error('Invalid Zstandard Huffman weight stream.');
      weights = decodeFseInterleaved(
        description.table,
        bytes.subarray(streamStart, end),
        255
      );
      offset = end;
    }

    return {
      tree: buildHuffmanTree(weights),
      bytesRead: offset
    };
  }

  const DEFAULT_LL_DISTRIBUTION = [
    4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1,
    2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 1, 1, 1, 1, 1,
    -1, -1, -1, -1
  ];
  const DEFAULT_ML_DISTRIBUTION = [
    1, 4, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1,
    -1, -1, -1, -1, -1
  ];
  const DEFAULT_OF_DISTRIBUTION = [
    1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1
  ];

  const LITERAL_LENGTH_BASE = [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    16, 18, 20, 22, 24, 28, 32, 40, 48, 64, 128, 256, 512,
    1024, 2048, 4096, 8192, 16384, 32768, 65536
  ];
  const LITERAL_LENGTH_BITS = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    1, 1, 1, 1, 2, 2, 3, 3, 4, 6, 7, 8, 9, 10, 11, 12,
    13, 14, 15, 16
  ];
  const MATCH_LENGTH_BASE = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18,
    19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34,
    35, 37, 39, 41, 43, 47, 51, 59, 67, 83, 99, 131, 259, 515,
    1027, 2051, 4099, 8195, 16387, 32771, 65539
  ];
  const MATCH_LENGTH_BITS = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 7, 8, 9, 10, 11,
    12, 13, 14, 15, 16
  ];

  function sequenceTable(bytes, offset, mode, kind, previous) {
    if (mode === 0) {
      if (kind === 'll') return { table: buildFseTable(DEFAULT_LL_DISTRIBUTION, 6), offset };
      if (kind === 'ml') return { table: buildFseTable(DEFAULT_ML_DISTRIBUTION, 6), offset };
      return { table: buildFseTable(DEFAULT_OF_DISTRIBUTION, 5), offset };
    }
    if (mode === 1) {
      if (offset >= bytes.length) throw new Error('Missing Zstandard RLE sequence symbol.');
      return { table: makeRleFseTable(bytes[offset]), offset: offset + 1 };
    }
    if (mode === 2) {
      const maximumLog = kind === 'of' ? 8 : 9;
      const maximumSymbol = kind === 'll' ? 35 : kind === 'ml' ? 52 : 31;
      const parsed = parseFseDescription(bytes, offset, maximumLog, maximumSymbol);
      return { table: parsed.table, offset: offset + parsed.bytesRead };
    }
    if (mode === 3) {
      if (!previous) throw new Error('Zstandard sequence table repeat has no previous table.');
      return { table: previous, offset };
    }
    throw new Error('Unsupported Zstandard sequence compression mode.');
  }

  class ZstdOutput {
    constructor(limit) {
      this.limit = limit;
      this.bytes = new Uint8Array(Math.min(65536, limit));
      this.length = 0;
      this.frameStart = 0;
    }
    ensure(additional) {
      const needed = this.length + additional;
      if (!Number.isSafeInteger(needed) || needed > this.limit) {
        throw new Error('Decompressed Roblox model exceeds the configured size limit.');
      }
      if (needed <= this.bytes.length) return;
      let capacity = this.bytes.length;
      while (capacity < needed) capacity = Math.min(this.limit, Math.max(capacity * 2, 1024));
      const grown = new Uint8Array(capacity);
      grown.set(this.bytes.subarray(0, this.length));
      this.bytes = grown;
    }
    append(bytes) {
      this.ensure(bytes.length);
      this.bytes.set(bytes, this.length);
      this.length += bytes.length;
    }
    repeat(value, count) {
      this.ensure(count);
      this.bytes.fill(value, this.length, this.length + count);
      this.length += count;
    }
    match(distance, count, windowSize) {
      if (!distance || distance > this.length - this.frameStart || distance > windowSize) {
        throw new Error('Invalid Zstandard match distance.');
      }
      this.ensure(count);
      let source = this.length - distance;
      for (let i = 0; i < count; i++) {
        this.bytes[this.length++] = this.bytes[source++];
      }
    }
    slice(start, end = this.length) {
      return this.bytes.slice(start, end);
    }
  }

  function readUInt16(bytes, offset) {
    if (offset + 2 > bytes.length) throw new Error('Truncated Zstandard block header.');
    return bytes[offset] | (bytes[offset + 1] << 8);
  }

  function readLiteralSection(block, state) {
    if (!block.length) throw new Error('Missing Zstandard literals section.');
    let offset = 0;
    const first = block[offset++];
    const type = first & 3;
    const sizeFormat = (first >>> 2) & 3;

    if (type <= 1) {
      let regeneratedSize;
      if (sizeFormat === 0 || sizeFormat === 2) {
        regeneratedSize = first >>> 3;
      } else if (sizeFormat === 1) {
        if (offset >= block.length) throw new Error('Truncated Zstandard literal header.');
        regeneratedSize = (first >>> 4) | (block[offset++] << 4);
      } else {
        if (offset + 2 > block.length) throw new Error('Truncated Zstandard literal header.');
        regeneratedSize = (first >>> 4) | (block[offset++] << 4) | (block[offset++] << 12);
      }

      if (regeneratedSize > MAX_CHUNK_BYTES) throw new Error('Zstandard literal section is too large.');
      if (type === 0) {
        if (offset + regeneratedSize > block.length) throw new Error('Truncated raw Zstandard literals.');
        return { literals: block.subarray(offset, offset + regeneratedSize), bytesRead: offset + regeneratedSize };
      }
      if (offset >= block.length) throw new Error('Missing Zstandard RLE literal byte.');
      const literal = new Uint8Array(regeneratedSize);
      literal.fill(block[offset]);
      return { literals: literal, bytesRead: offset + 1 };
    }

    const headerSize = sizeFormat < 2 ? 3 : sizeFormat === 2 ? 4 : 5;
    if (offset + headerSize - 1 > block.length) throw new Error('Truncated compressed Zstandard literal header.');
    let packed = first;
    for (let i = 1; i < headerSize; i++) packed += block[offset++] * (2 ** (i * 8));
    const fieldBits = sizeFormat < 2 ? 10 : sizeFormat === 2 ? 14 : 18;
    const fieldMask = (2 ** fieldBits) - 1;
    const regeneratedSize = Math.floor(packed / 16) & fieldMask;
    const compressedSize = Math.floor(packed / (2 ** (4 + fieldBits))) & fieldMask;

    if (regeneratedSize > MAX_CHUNK_BYTES || compressedSize > block.length - offset) {
      throw new Error('Invalid compressed Zstandard literal sizes.');
    }

    const compressed = block.subarray(offset, offset + compressedSize);
    let tree;
    let streamOffset = 0;
    if (type === 2) {
      const parsedTree = parseHuffmanTree(compressed, 0);
      tree = parsedTree.tree;
      streamOffset = parsedTree.bytesRead;
      state.huffmanTree = tree;
    } else {
      tree = state.huffmanTree;
      if (!tree) throw new Error('Zstandard treeless literals have no prior Huffman tree.');
    }

    const streams = compressed.subarray(streamOffset);
    let literals;
    if (sizeFormat === 0) {
      literals = decodeHuffmanStream(streams, regeneratedSize, tree);
    } else {
      if (streams.length < 6) throw new Error('Missing Zstandard Huffman jump table.');
      const stream1 = readUInt16(streams, 0);
      const stream2 = readUInt16(streams, 2);
      const stream3 = readUInt16(streams, 4);
      const stream4 = streams.length - 6 - stream1 - stream2 - stream3;
      if (stream4 < 0) throw new Error('Invalid Zstandard Huffman jump table.');
      const streamSizes = [stream1, stream2, stream3, stream4];
      const streamOutputSize = Math.ceil(regeneratedSize / 4);
      const parts = [];
      let source = 6;
      let produced = 0;
      for (let i = 0; i < 4; i++) {
        const size = Math.min(streamOutputSize, regeneratedSize - produced);
        const segment = streams.subarray(source, source + streamSizes[i]);
        if (size === 0) {
          if (segment.length !== 0) throw new Error('Unexpected data in an empty Zstandard Huffman stream.');
          parts.push(new Uint8Array(0));
        } else {
          parts.push(decodeHuffmanStream(segment, size, tree));
        }
        source += streamSizes[i];
        produced += size;
      }
      literals = new Uint8Array(regeneratedSize);
      let target = 0;
      for (const part of parts) {
        literals.set(part, target);
        target += part.length;
      }
    }

    return { literals, bytesRead: offset + compressedSize };
  }

  function decodeCompressedZstdBlock(block, state, output, windowSize) {
    const literalSection = readLiteralSection(block, state);
    const literals = literalSection.literals;
    let position = literalSection.bytesRead;
    if (position >= block.length) throw new Error('Missing Zstandard sequence count.');

    const first = block[position++];
    let sequenceCount = first;
    if (first === 0) {
      if (position !== block.length) {
        throw new Error('Unexpected data after an empty Zstandard sequence section.');
      }
      output.append(literals);
      return;
    }
    if (first >= 128 && first < 255) {
      if (position >= block.length) throw new Error('Truncated Zstandard sequence count.');
      sequenceCount = ((first - 128) << 8) + block[position++];
    } else if (first === 255) {
      if (position + 2 > block.length) throw new Error('Truncated Zstandard sequence count.');
      sequenceCount = 0x7f00 + block[position] + (block[position + 1] << 8);
      position += 2;
    }
    if (sequenceCount > 100000) throw new Error('Too many Zstandard sequences.');
    if (position >= block.length) throw new Error('Missing Zstandard sequence compression modes.');

    const modes = block[position++];
    if (modes & 3) throw new Error('Reserved Zstandard sequence mode bits are set.');
    const literalMode = (modes >>> 6) & 3;
    const offsetMode = (modes >>> 4) & 3;
    const matchMode = (modes >>> 2) & 3;

    const literalTable = sequenceTable(block, position, literalMode, 'll', state.previousTables.ll);
    position = literalTable.offset;
    const offsetTable = sequenceTable(block, position, offsetMode, 'of', state.previousTables.of);
    position = offsetTable.offset;
    const matchTable = sequenceTable(block, position, matchMode, 'ml', state.previousTables.ml);
    position = matchTable.offset;

    state.previousTables = {
      ll: literalTable.table,
      of: offsetTable.table,
      ml: matchTable.table
    };

    const stream = block.subarray(position);
    const bits = new ReverseBitReader(stream);
    let literalState = bits.read(literalTable.table.log);
    let offsetState = bits.read(offsetTable.table.log);
    let matchState = bits.read(matchTable.table.log);
    const recent = state.recentOffsets;

    let literalOffset = 0;
    for (let sequence = 0; sequence < sequenceCount; sequence++) {
      const literalEntry = literalTable.table.entries[literalState];
      const offsetEntry = offsetTable.table.entries[offsetState];
      const matchEntry = matchTable.table.entries[matchState];

      const literalCode = literalEntry.symbol;
      const offsetCode = offsetEntry.symbol;
      const matchCode = matchEntry.symbol;
      if (literalCode >= LITERAL_LENGTH_BASE.length ||
          matchCode >= MATCH_LENGTH_BASE.length ||
          offsetCode > 31) {
        throw new Error('Invalid Zstandard sequence symbol.');
      }

      const offsetValue = (2 ** offsetCode) + bits.read(offsetCode);
      const matchLength = MATCH_LENGTH_BASE[matchCode] + bits.read(MATCH_LENGTH_BITS[matchCode]);
      const literalLength = LITERAL_LENGTH_BASE[literalCode] + bits.read(LITERAL_LENGTH_BITS[literalCode]);

      if (literalOffset + literalLength > literals.length) {
        throw new Error('Zstandard sequence reads beyond its literal section.');
      }
      output.append(literals.subarray(literalOffset, literalOffset + literalLength));
      literalOffset += literalLength;

      let distance;
      if (offsetValue > 3) {
        distance = offsetValue - 3;
        recent[2] = recent[1];
        recent[1] = recent[0];
        recent[0] = distance;
      } else if (offsetValue === 3 && literalLength === 0) {
        distance = recent[0] - 1;
        recent[2] = recent[1];
        recent[1] = recent[0];
        recent[0] = distance;
      } else if (literalLength > 0) {
        const index = offsetValue - 1;
        distance = recent[index];
        if (index === 2) {
          recent[2] = recent[1];
          recent[1] = recent[0];
          recent[0] = distance;
        } else if (index === 1) {
          recent[1] = recent[0];
          recent[0] = distance;
        }
      } else if (offsetValue === 1) {
        distance = recent[1];
        recent[1] = recent[0];
        recent[0] = distance;
      } else if (offsetValue === 2) {
        distance = recent[2];
        recent[2] = recent[1];
        recent[1] = recent[0];
        recent[0] = distance;
      } else {
        distance = recent[0] - 1;
        recent[2] = recent[1];
        recent[1] = recent[0];
        recent[0] = distance;
      }

      output.match(distance, matchLength, windowSize);

      if (sequence + 1 < sequenceCount) {
        literalState = literalEntry.baseline + bits.read(literalEntry.bits);
        matchState = matchEntry.baseline + bits.read(matchEntry.bits);
        offsetState = offsetEntry.baseline + bits.read(offsetEntry.bits);
      }
    }

    if (literalOffset > literals.length) throw new Error('Invalid Zstandard literal offset.');
    output.append(literals.subarray(literalOffset));
    if (bits.remaining !== 0) {
      throw new Error('Zstandard sequence bitstream was not fully consumed.');
    }
  }

  function decompressZstd(input, expectedSize) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const output = new ZstdOutput(Math.min(MAX_CHUNK_BYTES, Math.max(expectedSize || 0, bytes.length * 32, 65536)));
    let offset = 0;
    let frameCount = 0;

    while (offset < bytes.length) {
      if (offset + 4 > bytes.length) throw new Error('Truncated Zstandard frame magic.');
      const magic = (
        bytes[offset] |
        (bytes[offset + 1] << 8) |
        (bytes[offset + 2] << 16) |
        (bytes[offset + 3] << 24)
      ) >>> 0;
      offset += 4;

      if ((magic & 0xfffffff0) === 0x184d2a50) {
        if (offset + 4 > bytes.length) throw new Error('Truncated Zstandard skippable frame.');
        const skipSize = (
          bytes[offset] |
          (bytes[offset + 1] << 8) |
          (bytes[offset + 2] << 16) |
          (bytes[offset + 3] << 24)
        ) >>> 0;
        offset += 4;
        if (skipSize > bytes.length - offset) throw new Error('Invalid Zstandard skippable frame size.');
        offset += skipSize;
        continue;
      }

      if (magic !== 0xfd2fb528) throw new Error('Unsupported Zstandard frame magic.');
      frameCount++;
      if (offset >= bytes.length) throw new Error('Missing Zstandard frame header.');

      const descriptor = bytes[offset++];
      if (descriptor & 0x08) throw new Error('Reserved Zstandard frame header bit is set.');
      const contentSizeFlag = descriptor >>> 6;
      const singleSegment = (descriptor & 0x20) !== 0;
      const checksumPresent = (descriptor & 0x04) !== 0;
      const dictionaryFlag = descriptor & 3;
      const dictionarySize = [0, 1, 2, 4][dictionaryFlag];
      let windowSize = 0;

      if (!singleSegment) {
        if (offset >= bytes.length) throw new Error('Missing Zstandard window descriptor.');
        const window = bytes[offset++];
        const exponent = window >>> 3;
        const mantissa = window & 7;
        const base = 2 ** (10 + exponent);
        windowSize = base + (base / 8) * mantissa;
      }

      if (offset + dictionarySize > bytes.length) throw new Error('Truncated Zstandard dictionary ID.');
      let dictionaryId = 0;
      for (let i = 0; i < dictionarySize; i++) {
        dictionaryId += bytes[offset++] * (2 ** (8 * i));
      }
      if (dictionaryId !== 0) {
        throw new Error('This Roblox model requires a Zstandard dictionary that is not available locally.');
      }

      let contentSizeBytes = [0, 2, 4, 8][contentSizeFlag];
      if (contentSizeFlag === 0 && singleSegment) contentSizeBytes = 1;
      if (offset + contentSizeBytes > bytes.length) throw new Error('Truncated Zstandard content size.');
      let frameContentSize = null;
      if (contentSizeBytes) {
        frameContentSize = 0;
        for (let i = 0; i < contentSizeBytes; i++) {
          frameContentSize += bytes[offset++] * (2 ** (8 * i));
        }
        if (contentSizeBytes === 2) frameContentSize += 256;
        if (!Number.isSafeInteger(frameContentSize) || frameContentSize > MAX_CHUNK_BYTES) {
          throw new Error('Zstandard frame content size exceeds the scan limit.');
        }
      }

      if (singleSegment) windowSize = frameContentSize || MAX_CHUNK_BYTES;
      if (!windowSize || windowSize > MAX_CHUNK_BYTES) {
        throw new Error('Zstandard frame window exceeds the scan limit.');
      }

      const state = {
        huffmanTree: null,
        previousTables: { ll: null, of: null, ml: null },
        recentOffsets: [1, 4, 8]
      };
      const frameStart = output.length;
      output.frameStart = frameStart;
      let lastBlock = false;

      while (!lastBlock) {
        if (offset + 3 > bytes.length) throw new Error('Truncated Zstandard block header.');
        const header = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
        offset += 3;
        lastBlock = (header & 1) !== 0;
        const blockType = (header >>> 1) & 3;
        const blockSize = header >>> 3;
        const blockLimit = Math.min(windowSize, 128 * 1024);
        const blockStart = output.length;

        if (blockSize > blockLimit) throw new Error('Zstandard block exceeds the supported maximum size.');
        if (blockType === 0) {
          if (offset + blockSize > bytes.length) throw new Error('Truncated raw Zstandard block.');
          output.append(bytes.subarray(offset, offset + blockSize));
          offset += blockSize;
        } else if (blockType === 1) {
          if (offset >= bytes.length) throw new Error('Missing Zstandard RLE block byte.');
          output.repeat(bytes[offset++], blockSize);
        } else if (blockType === 2) {
          if (offset + blockSize > bytes.length) throw new Error('Truncated compressed Zstandard block.');
          decodeCompressedZstdBlock(bytes.subarray(offset, offset + blockSize), state, output, windowSize);
          offset += blockSize;
        } else {
          throw new Error('Reserved Zstandard block type.');
        }

        if (output.length - blockStart > blockLimit) {
          throw new Error('Decompressed Zstandard block exceeds the supported maximum size.');
        }
      }

      if (checksumPresent) {
        if (offset + 4 > bytes.length) throw new Error('Truncated Zstandard content checksum.');
        offset += 4;
      }

      if (frameContentSize !== null && output.length - frameStart !== frameContentSize) {
        throw new Error('Zstandard frame content size did not match the decoded data.');
      }
    }

    if (!frameCount) throw new Error('No Zstandard data frames were found.');
    if (expectedSize !== undefined && output.length !== expectedSize) {
      throw new Error('Zstandard chunk size did not match the Roblox model header.');
    }
    return output.slice();
  }

  function decodeChunk(compressed, outputSize) {
    if (outputSize > MAX_CHUNK_BYTES) throw new Error('Roblox model chunk is too large.');
    if (compressed.length >= 4 &&
        compressed[0] === 0x28 && compressed[1] === 0xb5 &&
        compressed[2] === 0x2f && compressed[3] === 0xfd) {
      return decompressZstd(compressed, outputSize);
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
    let totalDecodedBytes = 0;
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
      totalDecodedBytes += data.byteLength;
      if (totalDecodedBytes > MAX_DECODED_MODEL_BYTES) {
        throw new Error('Decoded Roblox model exceeds the total scan size limit.');
      }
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
    if (prefix.startsWith('<roblox!')) return parseBinary(buffer);
    if (prefix.includes('<roblox')) {
      const text = new TextDecoder().decode(bytes);
      return parseXml(text);
    }
    throw new Error('Roblox returned an unsupported asset file format.');
  }

  self.RoImprAssetDependencyParser = { parse };
})();
