/** Extra layers around the Gulf: what each class is called and how it is drawn. */
export interface Cls { ar: string; c: string; w?: number; o?: number; pat?: number; icon?: string; size?: number; far?: number }
export interface SecLayer { file: string; group: string; ar: string; line: boolean; cls: Cls[] }
export const GROUPS: Record<string, string> = { oil: 'النفط والغاز', power: 'الكهرباء', water: 'المياه', sea: 'البحر', move: 'النقل والاتصالات' };
export const SECTIONS: Record<string, SecLayer> = {
  pw_lines: { file: 'power', group: 'power', ar: 'خطوط نقل الكهرباء', line: true, cls: [{ ar: '380 ك.ف فأكثر', c: '#c79bff', w: 1.7 }, { ar: '220–330 ك.ف', c: '#a57df2', w: 1.2, o: 0.85 }, { ar: '110–154 ك.ف', c: '#8a6bd6', w: 0.8, o: 0.6 }, { ar: 'قيد الإنشاء', c: '#a57df2', w: 1.1, o: 0.7, pat: 1 }] },
  pw_plants: { file: 'power', group: 'power', ar: 'محطات التوليد', line: false, cls: [{ ar: 'غاز', c: '#c9a6ff' }, { ar: 'نفط / ديزل', c: '#ffa57a' }, { ar: 'فحم', c: '#b9b2a8' }, { ar: 'كهرومائية', c: '#6fc0ff', icon: 'dam' }, { ar: 'نووية', c: '#ff7ea3' }, { ar: 'أخرى / غير محدد', c: '#d8d0ea' }] },
  pw_renew: { file: 'power', group: 'power', ar: 'الشمس والرياح', line: false, cls: [{ ar: 'شمسية', c: '#ffe066', icon: 'solar' }, { ar: 'رياح', c: '#8ff0d0', icon: 'solar' }] },
  pw_subs: { file: 'power', group: 'power', ar: 'محطات التحويل', line: false, cls: [{ ar: '380 ك.ف فأكثر', c: '#c79bff', icon: 'sub', size: 17, far: 1300 }, { ar: '220–330 ك.ف', c: '#a57df2', icon: 'sub', size: 15, far: 900 }] },
  wt_main: { file: 'water', group: 'water', ar: 'دجلة والفرات وروافدهما', line: true, cls: [{ ar: 'النهر الرئيسي', c: '#5fb0ff', w: 2.4 }, { ar: 'رافد', c: '#4f93e6', w: 1.4, o: 0.85 }] },
  wt_dams: { file: 'water', group: 'water', ar: 'السدود والنواظم', line: false, cls: [{ ar: 'سد', c: '#93c4ff', icon: 'dam', size: 19, far: 1500 }, { ar: 'ناظم / سدة', c: '#7aa6e6', icon: 'dam', size: 16, far: 700 }] },
  wt_marsh: { file: 'water', group: 'water', ar: 'الأهوار والسبخات', line: true, cls: [{ ar: 'هور / مستنقع', c: '#3fd6a6', w: 1.2, o: 0.85 }, { ar: 'سبخة ساحلية', c: '#37a48f', w: 0.9, o: 0.65 }] },
  sea_lanes: { file: 'sea', group: 'sea', ar: 'ممرات الملاحة', line: true, cls: [{ ar: 'خط / حدّ فصل', c: '#ff8fdc', w: 1.5 }, { ar: 'منطقة فصل', c: '#ff8fdc', w: 1, o: 0.7 }, { ar: 'مسار موصى به', c: '#ffb8ea', w: 1.1, o: 0.85, pat: 1 }, { ar: 'منطقة حذر', c: '#ffc9f0', w: 1, o: 0.6, pat: 1 }] },
  sea_anch: { file: 'sea', group: 'sea', ar: 'مناطق رسوّ السفن', line: true, cls: [{ ar: 'مرسى', c: '#f3a8ff', w: 1, o: 0.75, pat: 1 }] },
  sea_ports: { file: 'sea', group: 'sea', ar: 'الموانئ', line: false, cls: [{ ar: 'ميناء', c: '#eef3f4', icon: 'port', far: 4200 }, { ar: 'مرفأ صغير', c: '#aebdc4', icon: 'port', size: 16, far: 800 }] },
  tr_roads: { file: 'roads', group: 'move', ar: 'الطرق الرئيسية', line: true, cls: [{ ar: 'طريق سريع', c: '#f0ede4', w: 1.2, o: 0.8 }, { ar: 'طريق رئيسي', c: '#c9c6bc', w: 0.9, o: 0.6 }, { ar: 'طريق أولي', c: '#a5a59d', w: 0.7, o: 0.45 }, { ar: 'قيد الإنشاء', c: '#f0ede4', w: 0.9, o: 0.6, pat: 1 }] },
  tr_rail: { file: 'transport', group: 'move', ar: 'السكك الحديدية', line: true, cls: [{ ar: 'عاملة', c: '#ff7488', w: 1.6 }, { ar: 'قيد الإنشاء', c: '#ff7488', w: 1.3, o: 0.85, pat: 3 }, { ar: 'مقترحة', c: '#ff9fad', w: 1.1, o: 0.7, pat: 1 }, { ar: 'متوقفة / مهجورة', c: '#a8707b', w: 0.9, o: 0.6, pat: 2 }] },
  tr_air: { file: 'transport', group: 'move', ar: 'المطارات', line: false, cls: [{ ar: 'مطار برمز IATA', c: '#a8dcff', icon: 'air', far: 3600 }, { ar: 'مطار / مدرج آخر', c: '#8ca5b3', icon: 'air', size: 16, far: 1000 }, { ar: 'عسكري', c: '#b9a18c', icon: 'air', size: 16, far: 1000 }] },
  cb_sub: { file: 'cables', group: 'move', ar: 'الكابلات البحرية', line: true, cls: [{ ar: 'اتصالات / إنترنت', c: '#7dffb8', w: 1.7 }, { ar: 'كابل كهرباء', c: '#c79bff', w: 1.6 }, { ar: 'غير محدد النوع', c: '#b8f0cf', w: 1.1, o: 0.8 }] },
};
