// Playwright resolves the installed Chrome channel on Windows, macOS and Linux.
module.exports = process.env.CHROME_PATH
  ? {executablePath: process.env.CHROME_PATH}
  : {channel: 'chrome'};
