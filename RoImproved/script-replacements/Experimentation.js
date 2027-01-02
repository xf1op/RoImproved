(() => {
  'use strict';

  const roblox = window.Roblox || (window.Roblox = {});
  const current = roblox.ExperimentationService;

  // Preserve Roblox's real service if it was initialized before this bundle.
  if (current && typeof current.getAllValuesForLayer === 'function') return;

  // removeExperimentsEnabled redirects the native bundle here. Return empty
  // parameter sets so callers retain safe defaults without querying experiments.
  roblox.ExperimentationService = {
    projectLayerMetadataMaps: [],
    getAllValuesForLayer() {
      return Promise.resolve({});
    },
    logLayerExposure() {},
    logLayerExposureForMetadataKey() {},
    registerLayerMetadataAndGetParameters(response, layerName) {
      return response?.layers?.[layerName]?.parameters || {};
    }
  };
})();
