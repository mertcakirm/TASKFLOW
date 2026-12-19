const InvitationService = require('../services/InvitationService');

const invitationService = new InvitationService();

module.exports = {
  list: (req) => invitationService.list(req.valid.query),
  create: async (req) => ({ data: await invitationService.create(req.valid.body, req.user.id) }),
  remove: (req) => invitationService.revoke(req.params.id, req.user.id),
};
