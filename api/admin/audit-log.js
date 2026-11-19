/**
 * GET /api/admin/audit-log
 * Audit Log Viewer Endpoint
 * Access: super_admin only
 */

const { authenticateAdmin } = require('../_lib/adminAuth');
const { supabaseAdmin } = require('../_lib/supabase/client');

module.exports = async function handler(req, res) {
  const auth = await authenticateAdmin(req, res, ['super_admin']);
  if (!auth) return;

  if (req.method === 'GET') {
    const { page = 1, limit = 25, action } = req.query;

    try {
      let query = supabaseAdmin
        .from('audit_log')
        .select('*', { count: 'exact' });

      if (action && action.trim() !== '') {
        query = query.ilike('action', `%${action.trim()}%`);
      }

      const parsedPage = parseInt(page);
      const parsedLimit = parseInt(limit);
      const offset = (parsedPage - 1) * parsedLimit;

      query = query
        .order('created_at', { ascending: false })
        .range(offset, offset + parsedLimit - 1);

      const { data: logs, count, error } = await query;
      if (error) {
        return res.status(500).json({ success: false, error: error.message });
      }

      const totalPages = Math.ceil((count || 0) / parsedLimit);

      return res.status(200).json({
        success: true,
        data: logs || [],
        total: count || 0,
        page: parsedPage,
        totalPages
      });
    } catch (err) {
      console.error('[ADMIN-AUDIT-LOG-GET-ERROR]', err);
      return res.status(500).json({ success: false, error: 'Failed to retrieve audit log.' });
    }
  }

  res.setHeader('Allow', ['GET']);
  return res.status(405).json({ success: false, error: 'Method Not Allowed' });
};
