// Corporation glue: advertising, research, products, investors, dividends and bribes.
import { bribes, nextProductName, nextResearch, priceStep, shouldAccept, weakestProduct } from '../lib/corp.js';
import { affordable, fundsOf, safely } from './setup.js';

const BASE_RESEARCH = ['Hi-Tech R&D Laboratory', 'Market-TA.I', 'Market-TA.II'];
const PRODUCT_RESEARCH = ['uPgrade: Fulcrum', 'uPgrade: Capacity.I', 'uPgrade: Capacity.II'];
const LATE_RESEARCH = ['Overclock', 'Sti.mu', 'Automatic Drug Administration', 'Go-Juice', 'CPH4 Injections', 'Drones', 'Drones - Assembly', 'Self-Correcting Assemblers', 'Drones - Transport'];
const INVEST_PART = 0.01; // of the funds, each for design and marketing of a new product
const MIN_INVEST = 1e7;
const WINDOW = 30; // cycles an investment offer has to stagnate
const PRIVATE_ROUNDS = 4; // investment rounds taken before going public; bribes need funds, not ownership
const DIVIDEND = 0.2;
const BRIBE_PART = 0.01;
const MISSING_FILE = 'data/missing.txt'; // [{ name, missing }] reputation per faction, from act/work.js

export const improve = (ns, def) => {
  const c = ns.corporation;
  if (affordable(ns, c.getHireAdVertCost(def.name), def.products ? 0.2 : 0.02)) c.hireAdVert(def.name);
  const order = [...BASE_RESEARCH, ...(def.products ? PRODUCT_RESEARCH : []), ...LATE_RESEARCH];
  const done = order.filter((name) => c.hasResearched(def.name, name));
  const pick = nextResearch(order, done, c.getDivision(def.name).researchPoints, (name) => c.getResearchCost(def.name, name));
  if (pick !== null) safely(() => c.research(def.name, pick));
};

const launch = (ns, def, div, products) => {
  const c = ns.corporation;
  const invest = fundsOf(ns) * INVEST_PART;
  if (invest < MIN_INVEST) return;
  if (products.length >= div.maxProducts) c.discontinueProduct(def.name, weakestProduct(products));
  safely(() => c.makeProduct(def.name, def.main, nextProductName(div.products), invest, invest));
};

// Prices the finished products and keeps one in development. Returns the price multipliers.
export const develop = (ns, def, prices) => {
  const c = ns.corporation;
  const div = c.getDivision(def.name);
  const products = div.products.map((name) => c.getProduct(def.name, def.main, name));
  const finished = products.filter((p) => p.developmentProgress >= 100);
  const ta2 = c.hasResearched(def.name, 'Market-TA.II');
  const next = Object.fromEntries(finished.map((p) => [p.name, ta2 ? 1 : priceStep(prices[p.name] ?? 1, p)]));
  finished.forEach((p) => {
    c.sellProduct(def.name, def.main, p.name, 'MAX', `MP*${next[p.name]}`, true);
    if (ta2) c.setProductMarketTA2(def.name, p.name, true);
  });
  if (finished.length === products.length) launch(ns, def, div, products);
  return next;
};

// Takes investors while private, then goes public and pays dividends. Returns the offers seen.
// ready: { invest, listing }: whether the corporation is developed enough for the next round / the listing.
export const finance = (ns, offers, ready) => {
  const c = ns.corporation;
  const corp = c.getCorporation();
  if (corp.public) {
    if (corp.dividendRate !== DIVIDEND) c.issueDividends(DIVIDEND);
    return [];
  }
  const offer = c.getInvestmentOffer();
  if (offer.round > PRIVATE_ROUNDS) return ready.listing && c.goPublic(0) ? [] : offers;
  const seen = [...offers, offer.funds].slice(-WINDOW);
  return ready.invest && shouldAccept(seen, WINDOW) && c.acceptInvestmentOffer() ? [] : seen;
};

// Buys faction reputation with corporation funds once the valuation allows it. Returns the reputation bought.
export const bribeFactions = (ns) => {
  const c = ns.corporation;
  const k = c.getConstants();
  const corp = c.getCorporation();
  if (corp.valuation < k.bribeThreshold) return 0;
  const missing = JSON.parse(ns.read(MISSING_FILE) || '[]');
  const paid = bribes(missing, corp.funds, BRIBE_PART, k.bribeAmountPerReputation).filter((b) => c.bribe(b.faction, b.amount));
  return paid.reduce((rep, b) => rep + b.amount / k.bribeAmountPerReputation, 0);
};
