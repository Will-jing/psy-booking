import {
  AppointmentStatus,
  BillStatus,
  CounselorStatus,
  PaymentMethod,
  PrismaClient,
  Role,
  RoomStatus,
  ScheduleStatus,
} from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const DEFAULT_PASSWORD = 'admin123'
const DEFAULT_PASSWORD_HASH = bcrypt.hashSync(DEFAULT_PASSWORD, 10)

function getNextMonday(): Date {
  const now = new Date()
  const day = now.getDay()
  const distance = ((8 - day) % 7) || 7
  const monday = new Date(now)
  monday.setDate(now.getDate() + distance)
  monday.setHours(0, 0, 0, 0)
  return monday
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function formatTime(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

function addDays(baseDate: Date, days: number): Date {
  const d = new Date(baseDate)
  d.setDate(baseDate.getDate() + days)
  d.setHours(0, 0, 0, 0)
  return d
}

async function main(): Promise<void> {
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@psy.com' },
    update: {},
    create: {
      id: 'user-admin-psy',
      name: '系统管理员',
      email: 'admin@psy.com',
      phone: '13800000001',
      role: Role.ADMIN,
      passwordHash: DEFAULT_PASSWORD_HASH,
    },
  })

  const counselorUserA = await prisma.user.upsert({
    where: { email: 'liqing@psy.com' },
    update: {},
    create: {
      id: 'user-counselor-liqing',
      name: '李晴',
      email: 'liqing@psy.com',
      phone: '13800000002',
      role: Role.COUNSELOR,
      passwordHash: DEFAULT_PASSWORD_HASH,
    },
  })

  const counselorUserB = await prisma.user.upsert({
    where: { email: 'zhouwen@psy.com' },
    update: {},
    create: {
      id: 'user-counselor-zhouwen',
      name: '周雯',
      email: 'zhouwen@psy.com',
      phone: '13800000003',
      role: Role.COUNSELOR,
      passwordHash: DEFAULT_PASSWORD_HASH,
    },
  })

  const visitorUser = await prisma.user.upsert({
    where: { wechatOpenId: 'wx_openid_chenxiaoyu' },
    update: {},
    create: {
      id: 'user-visitor-chenxiaoyu',
      name: '陈小雨',
      phone: '13800000004',
      role: Role.VISITOR,
      wechatOpenId: 'wx_openid_chenxiaoyu',
    },
  })

  const counselorA = await prisma.counselor.upsert({
    where: { userId: counselorUserA.id },
    update: {},
    create: {
      id: 'counselor-liqing',
      userId: counselorUserA.id,
      title: '国家二级心理咨询师',
      specialty: '焦虑调节、情绪管理、职场压力',
      bio: '从业 8 年，累计个案 2000+，擅长帮助来访者快速建立情绪稳定策略。',
      pricePerSession: 50000,
      status: CounselorStatus.ACTIVE,
    },
  })

  const counselorB = await prisma.counselor.upsert({
    where: { userId: counselorUserB.id },
    update: {},
    create: {
      id: 'counselor-zhouwen',
      userId: counselorUserB.id,
      title: '婚姻家庭咨询师',
      specialty: '亲密关系、家庭沟通、边界建立',
      bio: '聚焦亲密关系修复与冲突沟通，帮助来访者在关系中建立清晰边界。',
      pricePerSession: 68000,
      status: CounselorStatus.ACTIVE,
    },
  })

  await prisma.room.upsert({
    where: { name: '静心室 A' },
    update: {},
    create: {
      id: 'room-a',
      name: '静心室 A',
      location: '3F-301',
      capacity: 2,
      status: RoomStatus.ACTIVE,
      equipment: JSON.stringify({ camera: true, whiteboard: true, soundproof: true }),
    },
  })

  await prisma.room.upsert({
    where: { name: '静心室 B' },
    update: {},
    create: {
      id: 'room-b',
      name: '静心室 B',
      location: '3F-302',
      capacity: 2,
      status: RoomStatus.ACTIVE,
      equipment: JSON.stringify({ camera: false, whiteboard: true, soundproof: true }),
    },
  })

  await prisma.room.upsert({
    where: { name: '团体辅导室 C' },
    update: {},
    create: {
      id: 'room-c',
      name: '团体辅导室 C',
      location: '5F-501',
      capacity: 6,
      status: RoomStatus.ACTIVE,
      equipment: JSON.stringify({ camera: true, projector: true, soundproof: true }),
    },
  })

  const categories = [
    { key: 'intake', name: '接访', description: '首次沟通与需求澄清', sortOrder: 1 },
    { key: 'followup', name: '跟进', description: '咨询后回访与持续支持', sortOrder: 2 },
    { key: 'objection', name: '异议处理', description: '处理价格、效果等顾虑', sortOrder: 3 },
    { key: 'conversion', name: '促单', description: '方案确认与服务成交', sortOrder: 4 },
  ]

  const catMap = new Map<string, string>()
  for (const c of categories) {
    const cat = await prisma.scriptCategory.upsert({
      where: { name: c.name },
      update: {},
      create: { id: `cat-${c.key}`, name: c.name, description: c.description, sortOrder: c.sortOrder },
    })
    catMap.set(c.key, cat.id)
  }

  const templates = [
    { id: 'tmpl-intake-first', catKey: 'intake', title: '初次来访接待流程', tags: '["首次接待","关系建立","需求澄清"]', content: '目标：让来访者快速建立安全感，明确本次咨询核心诉求。' },
    { id: 'tmpl-intake-trust', catKey: 'intake', title: '建立信任开场白', tags: '["开场白","信任建立"]', content: '今天这50分钟，我们会先听你最想解决的困扰。' },
    { id: 'tmpl-followup-48h', catKey: 'followup', title: '咨询后48小时回访', tags: '["回访","跟进"]', content: '你好，这两天你的睡眠和情绪波动有没有变化？' },
    { id: 'tmpl-objection-price', catKey: 'objection', title: '价格顾虑回应', tags: '["价格异议","价值沟通"]', content: '我们可以先从1次咨询开始，先验证是否能帮到你。' },
    { id: 'tmpl-objection-effect', catKey: 'objection', title: '效果怀疑回应', tags: '["效果异议","预期管理"]', content: '心理咨询不是立刻消除问题，而是帮你建立稳定的应对策略。' },
    { id: 'tmpl-conversion-pkg', catKey: 'conversion', title: '咨询方案确认与促单', tags: '["促单","方案确认"]', content: '建议先做4次短程方案，第1次评估与目标制定。' },
  ]

  for (const t of templates) {
    await prisma.scriptTemplate.upsert({
      where: { id: t.id },
      update: {},
      create: { id: t.id, categoryId: catMap.get(t.catKey)!, title: t.title, content: t.content, tags: t.tags },
    })
  }

  const nodes = [
    { id: 'node-root', templateId: 'tmpl-intake-first', parentId: null, sortOrder: 1, trigger: '来访者首次进入咨询室', response: '欢迎你来到这里。我们的沟通会被严格保密，你可以放心表达。' },
    { id: 'node-anxiety', templateId: 'tmpl-intake-first', parentId: 'node-root', sortOrder: 1, trigger: '来访者说"我最近总是很焦虑"', response: '听起来你已经被这种状态困扰了一段时间。最近一次焦虑发生在什么场景？' },
    { id: 'node-cant-start', templateId: 'tmpl-intake-first', parentId: 'node-root', sortOrder: 2, trigger: '来访者说"我不知道从哪里开始说"', response: '没关系，我们可以从最近让你最难受的一件小事开始。' },
    { id: 'node-privacy', templateId: 'tmpl-intake-first', parentId: 'node-anxiety', sortOrder: 1, trigger: '来访者担心隐私泄露', response: '你的担心很正常。除法律规定的特殊情况外，咨询内容不会向第三方透露。' },
    { id: 'node-persist', templateId: 'tmpl-intake-first', parentId: 'node-anxiety', sortOrder: 2, trigger: '来访者说"我怕自己坚持不下来"', response: '我们可以先把目标拆小，只约定一周内可执行的一步。' },
    { id: 'node-sleep', templateId: 'tmpl-intake-first', parentId: 'node-cant-start', sortOrder: 1, trigger: '来访者提到睡眠受影响', response: '了解了。我们今天先聚焦睡眠这个切口，找出触发点。' },
  ]

  for (const n of nodes) {
    await prisma.scriptNode.upsert({
      where: { id: n.id },
      update: {},
      create: { id: n.id, templateId: n.templateId, parentId: n.parentId, trigger: n.trigger, response: n.response, sortOrder: n.sortOrder },
    })
  }

  const weekStart = getNextMonday()
  const counselorIds = [counselorA.id, counselorB.id]
  const allSlots: { counselorId: string; scheduleId: string; date: string; hour: number }[] = []

  for (const cid of counselorIds) {
    for (let day = 0; day < 7; day++) {
      const d = addDays(weekStart, day)
      const dateStr = formatDate(d)
      for (let hour = 9; hour < 17; hour++) {
        const sch = await prisma.schedule.upsert({
          where: { counselorId_date_startTime: { counselorId: cid, date: dateStr, startTime: formatTime(hour) } },
          update: {},
          create: {
            id: `sch-${cid.slice(-5)}-${day}-${hour}`,
            counselorId: cid,
            date: dateStr,
            startTime: formatTime(hour),
            endTime: formatTime(hour + 1),
            status: ScheduleStatus.AVAILABLE,
          },
        })
        allSlots.push({ counselorId: cid, scheduleId: sch.id, date: dateStr, hour })
      }
    }
  }

  const slotA = allSlots.find(s => s.counselorId === counselorA.id && s.hour === 10)!
  const slotB = allSlots.find(s => s.counselorId === counselorB.id && s.hour === 14)!
  const slotC = allSlots.find(s => s.counselorId === counselorA.id && s.hour === 15)!

  const appts = [
    { id: 'appt-001', counselorId: counselorA.id, scheduleId: slotA.scheduleId, roomId: 'room-a', status: AppointmentStatus.CONFIRMED, date: slotA.date, hour: slotA.hour, price: 50000, billStatus: BillStatus.UNPAID, pm: null as PaymentMethod | null, notes: '首次咨询，关注近期焦虑与睡眠问题' },
    { id: 'appt-002', counselorId: counselorB.id, scheduleId: slotB.scheduleId, roomId: 'room-b', status: AppointmentStatus.COMPLETED, date: slotB.date, hour: slotB.hour, price: 68000, billStatus: BillStatus.PAID, pm: PaymentMethod.TRANSFER, notes: '关系冲突复盘与沟通练习' },
    { id: 'appt-003', counselorId: counselorA.id, scheduleId: slotC.scheduleId, roomId: 'room-c', status: AppointmentStatus.CANCELLED, date: slotC.date, hour: slotC.hour, price: 50000, billStatus: BillStatus.REFUNDED, pm: PaymentMethod.TRANSFER, notes: '原计划情绪调节训练' },
  ]

  for (const a of appts) {
    await prisma.schedule.update({ where: { id: a.scheduleId }, data: { status: ScheduleStatus.BOOKED } })

    const apptTime = new Date(`${a.date}T${formatTime(a.hour)}:00Z`)
    const appt = await prisma.appointment.upsert({
      where: { id: a.id },
      update: {},
      create: {
        id: a.id,
        visitorId: visitorUser.id,
        counselorId: a.counselorId,
        scheduleId: a.scheduleId,
        roomId: a.roomId,
        appointmentTime: apptTime,
        duration: 50,
        status: a.status,
        notes: a.notes,
        cancelReason: a.status === AppointmentStatus.CANCELLED ? '来访者突发出差，申请改期' : null,
      },
    })

    await prisma.bill.upsert({
      where: { appointmentId: appt.id },
      update: {},
      create: {
        id: `bill-${a.id}`,
        appointmentId: appt.id,
        amount: a.price,
        status: a.billStatus,
        paymentMethod: a.pm,
        paidAt: a.billStatus === BillStatus.PAID ? new Date() : null,
        notes: a.billStatus === BillStatus.PAID ? '已转账支付' : null,
      },
    })
  }

  console.log('Seed 完成! 用户4 咨询师2 咨询室3 分类4 模板6 节点6 排班112 预约3 账单3')
  console.log('管理员登录: admin@psy.com / admin123')
  console.log('咨询师登录: liqing@psy.com / admin123 或 zhouwen@psy.com / admin123')
}

main()
  .catch((e) => { console.error('Seed 失败:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
