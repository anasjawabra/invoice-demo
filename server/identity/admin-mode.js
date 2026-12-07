// The demo presents access management; staging explicitly enables the real service.
// A URL query or a browser flag can never enable writes on the server.
export const administrationMode = () => process.env.IIM_ADMINISTRATION_MODE === 'live' ? 'live' : 'demo';
