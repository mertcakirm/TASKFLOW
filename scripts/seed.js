// Geliştirme için örnek kullanıcı, proje ve görevler ekler. Mevcut verilere dokunmaz.
const { Op } = require('sequelize');
const { sequelize, User } = require('../src/context/context');
const { ROLES } = require('../src/constants/enums');
const ProjectRepository = require('../src/repositories/ProjectRepository');
const TaskRepository = require('../src/repositories/TaskRepository');
const UserRepository = require('../src/repositories/UserRepository');
const AttachmentService = require('../src/services/AttachmentService');
const AuthService = require('../src/services/AuthService');
const InvitationService = require('../src/services/InvitationService');
const ProjectService = require('../src/services/ProjectService');
const SessionService = require('../src/services/SessionService');
const TaskService = require('../src/services/TaskService');
const { today } = require('../src/utils/overdue');

const PASSWORD = 'Demo1234'; // tüm örnek kullanıcılar
const PEOPLE = {
  zeynep: ['Zeynep Kaya', ROLES.MANAGER],
  mehmet: ['Mehmet Demir', ROLES.USER],
  elif: ['Elif Şahin', ROLES.USER],
  can: ['Can Arslan', ROLES.USER],
  selin: ['Selin Öztürk', ROLES.USER],
};
const emailOf = (key) => `${key}@example.com`;

// owner: "ben" komuta verilen yöneticidir (verilmezse Zeynep)
// görev: [başlık, atanan, durum, öncelik, bugüne göre bitiş günü, etiketler, yorumlar]
const PROJECTS = [
  {
    name: 'Mobil Uygulama',
    description: 'iOS ve Android için ilk sürüm',
    owner: 'ben',
    members: ['mehmet', 'elif', 'zeynep'],
    tasks: [
      ['Giriş ekranını tasarla', 'elif', 'completed', 'high', -10, ['tasarım'], [['elif', 'Son hali ekte.']]],
      ['Oturum yenilemeyi ekle', 'mehmet', 'in-progress', 'urgent', -2, ['api', 'acil'], [['mehmet', 'Yarın biter.']]],
      ['Bildirim izinlerini ayarla', 'mehmet', 'pending', 'medium', 5, ['mobil']],
      ['Görev listesi ekranı', 'elif', 'in-progress', 'high', 0, ['tasarım', 'mobil']],
      ['Çökme raporlarını incele', null, 'pending', 'low', null, ['hata']],
      ['Tablet görünümü', 'elif', 'cancelled', 'low', -5, ['tasarım'], [['zeynep', 'İlk sürüme almıyoruz.']]],
    ],
  },
  {
    name: 'Web Sitesi Yenileme',
    description: 'Kurumsal sitenin yeni tasarımı ve içerikleri',
    owner: 'ben',
    members: ['can', 'selin'],
    tasks: [
      ['Ana sayfa metinlerini yaz', 'selin', 'completed', 'medium', -7, ['içerik']],
      ['Görselleri sıkıştır', 'can', 'completed', 'low', -3, ['performans']],
      ['İletişim formunu bağla', 'can', 'in-progress', 'high', 3, ['api']],
      ['Erişilebilirlik kontrolü', 'selin', 'pending', 'medium', 10, ['test']],
    ],
  },
  {
    name: 'Muhasebe Entegrasyonu',
    description: 'Faturaların muhasebe programına aktarılması',
    owner: 'zeynep',
    members: ['ben', 'can'],
    tasks: [
      ['Fatura alanlarını eşleştir', 'can', 'in-progress', 'urgent', -1, ['acil', 'api']],
      ['Test hesabı aç', 'zeynep', 'completed', 'medium', -12, []],
      [
        'Aktarım hatalarını raporla',
        'ben',
        'pending',
        'high',
        4,
        ['hata'],
        [['zeynep', 'Önce örnek dosyaya bakalım.']],
      ],
    ],
  },
  { name: 'Yaz Kampanyası', description: null, owner: 'ben', status: 'archived', members: ['selin'], tasks: [] },
];

const main = async () => {
  const email = process.argv[2];
  // Canlı kurulumda DOMAIN tanımlıdır: şifresi herkesçe bilinen hesaplar oraya eklenmesin
  if (process.env.DOMAIN) throw new Error('DOMAIN tanımlı: örnek veriler canlı ortama eklenmez.');
  if (await User.count({ where: { email: { [Op.in]: Object.keys(PEOPLE).map(emailOf) } } })) {
    throw new Error('Örnek kullanıcılar zaten var.');
  }
  const me = email && (await User.findOne({ where: { email, role: ROLES.MANAGER } }));
  if (email && !me) throw new Error(`${email} adresli bir yönetici yok.`);

  const sessions = new SessionService();
  const auth = new AuthService(new UserRepository(), sessions);
  const invitations = new InvitationService();
  const projects = new ProjectService(new ProjectRepository());
  const tasks = new TaskService(new TaskRepository());
  const attachments = new AttachmentService(tasks);

  const users = {};
  for (const [key, [name, role]] of Object.entries(PEOPLE)) {
    const { token } = await invitations.issue({ email: emailOf(key), role }, me?.id ?? null);
    const { user } = await auth.register({ token, name, password: PASSWORD });
    await sessions.revokeAll(user.id);
    users[key] = { ...user, twoFactor: true };
  }
  users.ben = me ? { id: me.id, role: me.role, twoFactor: true } : users.zeynep;

  const dayFromToday = (days) => new Date(Date.parse(today()) + days * 86400000).toISOString().slice(0, 10);

  let count = 0;
  for (const { owner: ownerKey, members, tasks: rows, ...data } of PROJECTS) {
    const owner = users[ownerKey];
    const { id: projectId } = await projects.createProject(data, owner.id);
    for (const key of members) {
      if (users[key].id !== owner.id) await projects.addMember(projectId, users[key].id, owner.id);
    }
    for (const [title, assignee, status, priority, due, tags, comments = []] of rows) {
      const values = { title, projectId, priority, tags };
      values.assigneeId = assignee && users[assignee].id;
      values.dueDate = due === null ? null : dayFromToday(due);
      const task = await tasks.createTask(values, owner.id);
      // Durumu atanan kişi değiştirir: görev geçmişi de dolu olur
      await tasks.updateTask(task.id, { version: task.version, status }, assignee ? users[assignee] : owner);
      for (const [author, body] of comments) await tasks.addComment(task.id, body, users[author].id);
      if (count === 0) {
        const note = Buffer.from('Giriş ekranı notları\n- Logo üstte\n- Tek sütun form\n');
        await attachments.add(task.id, 'tasarım-notları.txt', note, users[assignee].id);
      }
      count += 1;
    }
  }
  await invitations.issue({ email: 'davetli@example.com', role: ROLES.USER }, users.ben.id);

  console.log(`${Object.keys(PEOPLE).length} kullanıcı, ${PROJECTS.length} proje, ${count} görev eklendi.`);
  console.log(`Giriş: ${Object.keys(PEOPLE).map(emailOf).join(', ')} (şifre scripts/seed.js içinde)`);
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
