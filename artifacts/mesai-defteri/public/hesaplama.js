const hesapla = (() => {
  const K = { normal: 1.5, holiday: 1, bayram: 2 };
  const SATIR = { 'hafta-ici': 'Hafta içi', 'hafta-tatili': 'Hafta tatili', 'resmi-tatil': 'Resmî tatil', bayram: 'Bayram', 'tatil-asim': 'Tatilde 7,5 saat üstü', eksik: 'Devreden mesai' };
  const yuvarla = x => Math.round(x * 100) / 100;
  const gun = (t, n = 0) => { const [y, a, g] = String(t).split('-').map(Number); return new Date(y, a - 1, g - n); };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const izinliHafta = (t, iz) => !!iz?.size && [1, 2, 3, 4, 5, 6].some(n => iz.has(iso(gun(t, n))));

  const parcala = (k, { gunluk = 7.5, haftaTatili = 0, izinler } = {}) => {
    const saat = Number(k.hours) || 0, asim = saat > gunluk ? [{ satir: 'tatil-asim', saat: yuvarla(saat - gunluk), katsayi: 1.5 }] : [];
    if (saat <= 0) return [];
    if (k.paidMonth && String(k.date).endsWith('-00')) return [{ satir: 'eksik', saat, katsayi: K[k.type] ?? 1.5 }];
    if (k.type === 'holiday' || k.type === 'bayram') return [{ satir: k.type === 'bayram' ? 'bayram' : 'resmi-tatil', saat: Math.min(saat, gunluk), katsayi: K[k.type] }, ...asim];
    if (k.type !== 'fazla' && gun(k.date).getDay() === haftaTatili)
      return izinliHafta(k.date, izinler) ? asim.map(p => ({ ...p, satir: 'hafta-ici' })) : [{ satir: 'hafta-tatili', saat: gunluk, katsayi: 1.5 }, ...asim];
    return [{ satir: 'hafta-ici', saat, katsayi: 1.5 }];
  };

  const hesap = ({ netSalary = 0, dailyHours = 7.5, restDay = 0, entries = [], leaveDates = [], unpaidDays = 0, monthDays = 30 }) => {
    const gunluk = Number(dailyHours) || 7.5, maas = Number(netSalary) || 0, saatlik = maas / (30 * gunluk), izinler = new Set(leaveDates);
    const t = Object.fromEntries(Object.keys(SATIR).map(k => [k, [0, 0]]));
    for (const e of entries) for (const p of parcala(e, { gunluk, haftaTatili: restDay, izinler })) t[p.satir][0] += p.saat, t[p.satir][1] += p.saat * p.katsayi;
    t['hafta-ici'][0] += t['tatil-asim'][0], t['hafta-ici'][1] += t['tatil-asim'][1], t['tatil-asim'] = [0, 0];
    const lines = Object.entries(SATIR).map(([key, label]) => ({ key, label, hours: yuvarla(t[key][0]), amount: yuvarla(saatlik * t[key][1]) })).filter(l => l.hours > 0);
    const top = f => yuvarla(lines.reduce((s, l) => s + l[f], 0)), netTotal = top('amount');
    const deductedDays = unpaidDays && Math.max(0, 30 - Math.max(0, monthDays === 31 ? Math.min(30, 31 - unpaidDays) : 30 - unpaidDays)), deduction = yuvarla(maas / 30 * deductedDays);
    return { hourlyNet: yuvarla(saatlik), totalHours: top('hours'), netTotal, lines, deductedDays, deduction, net: yuvarla(maas - deduction + netTotal) };
  };
  return Object.assign(hesap, { parcala, izinliHafta });
})();
