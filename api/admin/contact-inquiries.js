/**
 * GET, PATCH /api/admin/contact-inquiries
 * Contact Inquiry Management Endpoint
 * Access: triage, super_admin
 */

const { authenticateAdmin, logAuditAction } = require('../_lib/adminAuth');
const { supabaseAdmin } = require('../_lib/supabase/client');

module.exports = async function handler(req, res) {
  const auth = await authenticateAdmin(req, res, ['triage', 'super_admin']);
  if (!auth) return;

  if (req.method === 'GET') {
    const { status, page = 1, limit = 50 } = req.query;

    try {
      let query = supabaseAdmin
        .from('contact_inquiries')
        .select(
          'tracking_id, full_name, email, phone, subject, message, status, created_at, admin_notes',
          { count: 'exact' }
        );

      if (status && status !== 'all') {
        query = query.eq('status', status);
      }

      const offset = (parseInt(page) - 1) * parseInt(limit);
      query = query
        .order('created_at', { ascending: false })
        .range(offset, offset + parseInt(limit) - 1);

      const { data: inquiries, count, error } = await query;
      if (error) {
        return res.status(500).json({ success: false, error: error.message });
      }

      return res.status(200).json({
        success: true,
        data: inquiries || [],
        total: count || 0,
        page: parseInt(page),
        limit: parseInt(limit)
      });
    } catch (err) {
      console.error('[ADMIN-CONTACT-INQUIRIES-GET-ERROR]', err);
      return res.status(500).json({ success: false, error: 'Failed to retrieve contact inquiries.' });
    }
  }

  if (req.method === 'PATCH') {
    const { tracking_id, status, admin_notes, admin_reply_note } = req.body || {};

    if (!tracking_id) {
      return res.status(400).json({ success: false, error: 'tracking_id is required.' });
    }

    const VALID_STATUSES = ['new', 'replied', 'closed'];
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}.`
      });
    }

    try {
      const updates = {};
      if (status) updates.status = status;
      const noteToSave = admin_notes !== undefined ? admin_notes : admin_reply_note;
      if (noteToSave !== undefined) updates.admin_notes = noteToSave;

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ success: false, error: 'No updatable fields provided.' });
      }

      const { data: updated, error } = await supabaseAdmin
        .from('contact_inquiries')
        .update(updates)
        .eq('tracking_id', tracking_id)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ success: false, error: error.message });
      }

      await logAuditAction({
        adminId: auth.user.id,
        adminName: auth.profile.full_name,
        action: 'UPDATE_CONTACT_INQUIRY_STATUS',
        resourceType: 'contact_inquiries',
        resourceId: tracking_id,
        metadata: { status, hasReplyNote: noteToSave !== undefined }
      });

      return res.status(200).json({ success: true, inquiry: updated });
    } catch (err) {
      console.error('[ADMIN-CONTACT-INQUIRIES-PATCH-ERROR]', err);
      return res.status(500).json({ success: false, error: 'Failed to update contact inquiry: ' + err.message });
    }
  }

  res.setHeader('Allow', ['GET', 'PATCH']);
  return res.status(405).json({ success: false, error: 'Method Not Allowed' });
};
