export function sameStoredAnswer(left: string, right: string): boolean {
  if (left === right) return true;
  const parse = (value: string) => {
    const match = /^(-?)(\d{1,12})(?:[.,](\d{1,8}))?(?:\s*\/\s*(\d{1,12}))?$/.exec(value.trim());
    if (!match) return null;
    const fraction = match[3] || '';
    const denominator = BigInt(match[4] || '1') * BigInt(10) ** BigInt(fraction.length);
    if (!denominator) return null;
    return [BigInt(match[1] + match[2] + fraction), denominator] as const;
  };
  const a = parse(left);
  const b = parse(right);
  return Boolean(a && b && a[0] * b[1] === b[0] * a[1]);
}

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    .replace(/[−–]/g, '-').trim().replace(/[.!?]+$/, '')
    .replace(/\s*;\s*|,\s+|\s+va\s+/g, ';')
    .replace(/\s*([=<>+/])\s*/g, '$1').replace(/\s+/g, ' ');
}

const unitNames: Readonly<Partial<Record<string, string>>> = {
  'met': 'm', 'met vuong': 'm2', 'met khoi': 'm3',
  'xang-ti-met': 'cm', 'xang-ti-met vuong': 'cm2', 'xang-ti-met khoi': 'cm3',
  'de-xi-met': 'dm', 'de-xi-met vuong': 'dm2', 'de-xi-met khoi': 'dm3',
  'mi-li-met': 'mm', 'ki-lo-met': 'km', 'ki-lo-gam': 'kg',
  'lit': 'l', 'd': 'dong', 'phan tram': '%', 'do c': '°c',
};

function quantity(value: string, allowDecimalDot: boolean) {
  const parts = /^(-?\d(?:[\d., ]*\d)?(?:\/\d+)?)(?:\s*([a-z%°]+[23]?(?:[ /-]+[a-z°]+[23]?)*))?$/.exec(value);
  if (!parts) return;
  let number = parts[1];
  // In a Vietnamese integer, a period or space can group thousands.
  if (/^-?\d{1,3}(?: \d{3})+(?:,\d+)?$/.test(number)) number = number.replace(/ /g, '');
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(number) && (!allowDecimalDot || number.includes(',') || number.split('.').length > 2)) {
    number = number.replace(/\./g, '');
  }
  if (!/^-?\d+(?:[.,]\d+|\/[1-9]\d*)?$/.test(number)) return;
  const unit = parts[2] ?? '';
  return { number, unit: unitNames[unit] ?? unit };
}

export function checkPracticeAnswer(value: string, keys: string, question: string): boolean {
  const attempt = normalize(value);
  if (!attempt) return false;
  const prompt = normalize(question);
  return keys.split('|').some(key => {
    const expected = normalize(key);
    if (attempt === expected) return true;
    if (/^\d+(?:;\d+)+$/.test(expected) && attempt.replace(/,/g, ';') === expected) return true;
    const answer = quantity(expected, false);
    if (!answer) return false;
    const typed = quantity(attempt, answer.number.includes(','));
    if (!typed || (typed.unit && typed.unit !== answer.unit)) return false;
    if (answer.number.includes('/')) {
      if (/rut gon/.test(prompt)) return typed.number === answer.number;
      if (/(?:phan so|ti so)/.test(prompt) && !typed.number.includes('/')) return false;
    }
    return sameStoredAnswer(typed.number, answer.number);
  });
}
