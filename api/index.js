// Vercel serverless entry — Express app ko function ke tor par chalata hai.
// Saari /api/* requests vercel.json ki rewrite se yahan aati hain.
import app from '../server/index.js';

export const config = {
  api: {
    bodyParser: false, // Express khud body parse karega
  },
};

export default app;
