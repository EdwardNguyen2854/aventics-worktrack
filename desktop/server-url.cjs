function serverUrl(value = 'http://127.0.0.1:4177') {
  const url = new URL(value);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Use an HTTPS server origin, or HTTP on localhost only.');
  }
  return url;
}
module.exports = {serverUrl};
