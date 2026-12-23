"use strict";
/** Tests never launch a browser: using puppeteer is an error the caller has to handle. */
module.exports = {
  launch: async () => {
    throw new Error("puppeteer is stubbed out in the tests");
  }
};
