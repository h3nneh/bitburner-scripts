// One-shot: applies for software jobs (and promotions) at the megacorps and lists them for the workers.
import { REP_GOAL, openCompanies } from '../lib/company.js';
import { statusFile, statusText } from '../lib/status.js';

const FIELD = 'Software';
const JOBS_FILE = 'data/jobs.txt'; // companies where the player holds a job that still needs reputation

/** @param {NS} ns */
export async function main(ns) {
  const sing = ns.singularity;
  const open = openCompanies(ns.getPlayer().factions, (company) => sing.getCompanyRep(company));
  open.forEach((company) => sing.applyToCompany(company, FIELD));
  const jobs = ns.getPlayer().jobs;
  const held = open.filter((company) => jobs[company] !== undefined);
  ns.write(JOBS_FILE, JSON.stringify(held), 'w');
  const rows = held.map((company) => [company, `${Math.round(sing.getCompanyRep(company) / 1000)}k of ${REP_GOAL / 1000}k rep`]);
  ns.write(statusFile('company'), statusText(rows.length > 0 ? rows : [['jobs', 'none yet']], Date.now()), 'w');
}
