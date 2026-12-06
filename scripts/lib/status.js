// Status files that the dashboard shows: status/<name>.txt = { at, rows: [[label, value], ...] }.

export const statusFile = (name) => `status/${name}.txt`;
export const statusText = (rows, now) => JSON.stringify({ at: now, rows });

// Parses a status file; null if it is missing or broken.
export const parseStatus = (text) => {
  try {
    const data = JSON.parse(text);
    return Array.isArray(data?.rows) ? data : null;
  } catch {
    return null;
  }
};
