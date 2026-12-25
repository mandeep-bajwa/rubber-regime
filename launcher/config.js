// Where the launcher looks for new games and updates. It uses whichever has the newest catalog.
const test = !require('electron').app.isPackaged && process.env.ARCADE_TEST_SOURCE;
module.exports = {
  sources: test ? [test] : ['https://raw.githubusercontent.com/mandeep-bajwa/cousin-arcade/main/', 'https://raw.githubusercontent.com/mandeep-bajwa/rubber-regime/arcade/'],
  // Games are served to themselves from this address so saves, invite links and online rooms work as they do on the web.
  gameHost: 'https://mandeep-bajwa.github.io/',
  downloads: 'https://github.com/mandeep-bajwa/rubber-regime/tree/arcade#readme'
};
