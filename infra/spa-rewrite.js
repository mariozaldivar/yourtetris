// CloudFront Function: las rutas sin extensión (/s/<id>, /me) sirven la SPA.
// eslint-disable-next-line no-unused-vars -- CloudFront la invoca por su nombre.
function handler(event) {
  const request = event.request;
  if (!request.uri.includes(".")) request.uri = "/index.html";
  return request;
}
