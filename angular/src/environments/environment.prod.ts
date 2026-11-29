export const environment = {
  production: true,
  apiUrl: 'https://faunascan.cloud-ip.cc/api',
  // SA-03: Cloudinary (API externa para las fotos). El preset es "unsigned": no se necesita API secret en el frontend.
  cloudinaryCloudName: 'knob077t',
  cloudinaryUploadPreset: 'faunascan',
};
