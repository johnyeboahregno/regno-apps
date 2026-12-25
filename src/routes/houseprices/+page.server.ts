import raw from '#lib/houseprices/data.json';
import { parseHousePrices } from '#lib/houseprices/houseprices.ts';

// Behind the same Sign in with Regno as every other page. The data is static, checked once at start-up.
const data = parseHousePrices(raw);

export const load = () => data;
