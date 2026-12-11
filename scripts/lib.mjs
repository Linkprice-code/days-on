import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = path.join(ROOT, 'data');

/** 한국 시간 기준 YYYY-MM-DD */
export function kstDate(d = new Date(), offsetDays = 0) {
  const t = new Date(d.getTime() + 9 * 3600e3 + offsetDays * 86400e3);
  return t.toISOString().slice(0, 10);
}
export function kstIso(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600e3).toISOString().replace('Z', '+09:00');
}

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
export function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 1) + '\n');
}

export function sha1(s) { return crypto.createHash('sha1').update(s).digest('hex'); }

export function stripTags(s = '') {
  return String(s).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
}

const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

/** 브랜드 관련 글만 통과. needCategory=true 인 브랜드는 건기식 관련 단어가 함께 나와야 함 */
export function matchesBrand(brand, text, categoryWords = []) {
  const t = norm(text);
  if (!brand.mustInclude.some((k) => t.includes(norm(k)))) return false;
  if ((brand.exclude || []).some((k) => t.includes(norm(k)))) return false;
  if (brand.needCategory && categoryWords.length && !categoryWords.some((k) => t.includes(norm(k)))) return false;
  return true;
}

/* ---------- 키워드 기반 분류 (정확한 감성분석이 아니라 키워드 매칭 추정치) ---------- */
const POS = ['효과', '효과봤', '좋아', '좋았', '좋네', '추천', '만족', '최고', '재구매', '꾸준히', '정착', '인생템', '강추', '대박', '편해', '먹기 편', '목넘김', '개선', '가성비', '선물하기 좋', '든든'];
const NEG = ['부작용', '효과 없', '효과없', '실망', '별로', '냄새', '비린', '이물질', '리콜', '회수', '불만', '비싸', '최악', '환불', '위반', '적발', '알레르기', '두드러기', '복통', '설사', '속쓰림', '허위', '과장', '불친절', '배송 지연', '먹기 힘', '알약이 커'];
const ISSUE = ['리콜', '회수', '적발', '이물질', '식약처', '위반', '소송', '행정처분', '허위광고', '과대광고', '허위·과대', '부당광고', '기능성 미인정', '부작용', '판매중지', '영업정지', '논란', '갑질', '공정위', '표시광고법'];
const MARKETING = ['신제품', '출시', '협업', '콜라보', '팝업', '모델', '광고', '캠페인', '앰버서더', '인플루언서', '체험단', '서포터즈', '입점', '박람회', '라이브', '쇼핑라이브', '기획전', '한정판', '리뉴얼', '이벤트', '수출', '올리브영', '임상'];
const PROMO = ['할인', '특가', '쿠폰', '1+1', '2+1', '무료배송', '증정', '이벤트', '타임세일', '최저가', '적립', '선착순', '세일', '%', '원 할인', '사은품', '정기구독', '정기배송', '첫구매', '체험분'];
const PRODUCTS = ['유산균', '프로바이오틱스', '비타민', '멀티비타민', '비타민C', '비타민D', '오메가3', '콜라겐', '루테인', '밀크씨슬', '마그네슘', '아연', '철분', '칼슘', '단백질', '프로틴', '홍삼', '글루타치온', '다이어트', '가르시니아', '크릴오일', '코큐텐', '쏘팔메토', '엽산', '흑염소', '선물세트'];

const hits = (text, list) => list.filter((k) => String(text).toLowerCase().includes(k.toLowerCase()));

export function sentiment(text) {
  const p = hits(text, POS).length, n = hits(text, NEG).length;
  return p > n ? 'positive' : n > p ? 'negative' : 'neutral';
}
export const issueHits = (t) => hits(t, ISSUE);
export const marketingHits = (t) => hits(t, MARKETING);
export const promoHits = (t) => hits(t, PROMO).filter((k) => k !== '%' || /\d+\s*%/.test(t));
export const productHits = (t) => hits(t, PRODUCTS);

/** 후킹 문구: 카피 중 첫 문장 또는 느낌표/물음표가 있는 짧은 문장 */
export function hookOf(copy = '') {
  const parts = String(copy).split(/(?<=[!?！？])|\n|\|/).map((s) => s.trim()).filter(Boolean);
  return parts.find((s) => /[!?！？]/.test(s) && s.length <= 60) || parts[0] || '';
}

export async function fetchJson(url, opts = {}, retries = 2) {
  let last;
  for (let i = 0; i <= retries; i++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
      const text = await r.text();
      if (!r.ok) { const e = new Error(`HTTP ${r.status}: ${text.slice(0, 300)}`); e.status = r.status; throw e; }
      return JSON.parse(text);
    } catch (e) {
      last = e;
      if (e.status && e.status < 500 && e.status !== 429) break;
      await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
    }
  }
  throw last;
}
