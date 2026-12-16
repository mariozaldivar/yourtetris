// CloudFront Function: agrega la CSP. El plan Free de CloudFront no admite políticas
// de headers propias. Terraform pone aquí el contenido de csp.txt.
// eslint-disable-next-line no-unused-vars -- CloudFront la invoca por su nombre.
function handler(event) {
  const response = event.response;
  response.headers["content-security-policy"] = { value: "__CSP__" };
  return response;
}
