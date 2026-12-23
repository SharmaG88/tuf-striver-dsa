"use strict";
/** node-fetch stand-in: hands every request to the global.fetch installed by the test. */
module.exports = (...args) => global.fetch(...args);
module.exports.default = module.exports;
