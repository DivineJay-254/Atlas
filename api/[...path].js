import { routeApiRequest } from './_router.js';

// The only serverless function in this deployment. It serves every
// hosted /api/* endpoint through the router in _router.js, which
// keeps Atlas inside the Vercel Hobby function limit.
export default function handler(req, res) {
  return routeApiRequest(req, res);
}
