var Roblox = Roblox || {};

Roblox.BundleDetector = (function () {
    var loaded = {};

    return {
        jsBundlesLoaded: loaded,
        bundlesReported: {},
        counterNames: {},
        loadStates: {
            loadSuccess: "loadSuccess",
            loadFailure: "loadFailure",
            executionFailure: "executionFailure"
        },
        bundleContentTypes: {
            javascript: "javascript",
            css: "css"
        },
        timing: undefined,

        setTiming: function (value) {
            this.timing = value;
        },

        getLoadTime: function () {
            if (this.timing && this.timing.domComplete) {
                return this.getCurrentTime() - this.timing.domComplete;
            }
        },

        getCurrentTime: function () {
            return Date.now();
        },

        getCdnProviderName: function (url, callback) {
            if (typeof callback === "function") callback();
        },

        getCdnProviderAndReportMetrics: function () {},
        reportMetrics: function () {},
        logToEphemeralCounter: function () {},
        logToEventStream: function () {},
        getCdnInfo: function () {},
        reportBundleError: function () {},

        bundleDetected: function (name) {
            loaded[name] = true;
        },

        verifyBundles: function () {}
    };
})();

Roblox.BundleDetector.setTiming(window.performance && window.performance.timing);
