const q = () => { const b = { select: () => b, eq: () => b, order: () => b, in: () => b, then: (r) => Promise.resolve({ data: [], error: null }).then(r) }; return b; };
export const createClient = () => ({ auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({}) }, from: q, rpc: async () => ({ data: null, error: null }) });
