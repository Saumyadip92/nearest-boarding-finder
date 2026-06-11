// Candidate pre-filter for practical long-distance boarding stations.
//
// The full Datameet dataset contains every kind of rail point: halts, cabins,
// block huts, yards, bypass cabins, and tiny suburban stops. The availability
// provider is expensive to call one station at a time, so the search should
// prove nearest among stations that are plausible boarding points.

const CURATED_MAJOR_CODES = new Set([
  "NDLS", "DLI", "NZM", "DEE", "ANVT", "GZB", "FDB", "BVH", "PWL", "KSV",
  "MTJ", "AGC", "AF", "DHO", "MRA", "GWL", "DBA", "DAA", "JHS", "BINA",
  "BHS", "BPL", "RKMP", "ET", "BZU", "PAR", "NGP", "SEG", "WR", "CD",
  "BPQ", "KZJ", "WL", "SC", "HYB", "KCG", "BZA", "GNT", "OGL", "NLR",
  "RU", "TPTY", "MAS", "MS", "KPD", "SA", "ED", "TUP", "CBE", "PGT",
  "SRR", "TCR", "AWY", "ERS", "ERN", "ALLP", "QLN", "TVC", "NCJ", "MAQ",
  "CLT", "CAN", "KGQ", "MAJN", "CSMT", "CSTM", "BCT", "DR", "LTT", "BDTS", "BVI", "PNVL",
  "KYN", "TNA", "PUNE", "LNL", "MRJ", "KOP", "SUR", "GR", "WADI", "BIDR",
  "BAY", "GTL", "DMM", "YNK", "YPR", "SBC", "BNC", "KJM", "MYS",
  "ASK", "DVG", "UBL", "DWR", "LD", "JP", "AII", "BHL", "COR", "UDZ",
  "ADI", "BRC", "BH", "ST", "VAPI", "PNBE", "GAYA", "DDU", "BSB", "PRYJ",
  "CNB", "LKO", "BE", "MB", "MUT", "DHN", "RNC", "TATA", "HWH", "KOAA",
  "SDAH", "KGP", "BBS", "KUR", "BAM", "VSKP", "RJY", "CDG", "UMB", "LDH",
  "ASR", "PNP", "HW", "DDN", "GKP", "GHY", "NJP", "MDU", "TPJ", "TEN",
]);

const OPERATIONAL_CODE_RE = /^(?:XX|YY|X|CBE|BSP|KPD)-/i;
const OPERATIONAL_NAME_RE =
  /\b(?:HALT|HLT|CABIN|CBN|BLOCK|HUT|DEPOT|YARD|SICK\s*LINE|LOCO|GOODS|BYPASS|PANEL|WASHING|SIDING|SPLIT|CHORD|OUTER)\b/i;

const HIGH_CONFIDENCE_NAME_RE =
  /\b(?:JUNCTION|JN\.?|CENTRAL|TERMINAL|TERMINUS|TRM|CANTT|CANTONMENT)\b/i;

const MEDIUM_CONFIDENCE_NAME_RE = /\b(?:CITY|TOWN)\b/i;

export function getBoardingStationScore(station) {
  const code = String(station?.code || "").trim().toUpperCase();
  const name = String(station?.name || "").trim().toUpperCase();

  if (!code || !name) return 0;
  if (OPERATIONAL_CODE_RE.test(code) || OPERATIONAL_NAME_RE.test(name)) return 0;

  let score = 0;

  if (CURATED_MAJOR_CODES.has(code)) score += 100;
  if (HIGH_CONFIDENCE_NAME_RE.test(name)) score += 70;
  if (MEDIUM_CONFIDENCE_NAME_RE.test(name)) score += 40;

  // Short station codes are often older, busier stations. This is only a weak
  // hint and never enough by itself to include a station.
  if (code.length <= 3) score += 5;

  return score;
}

export function isLikelyBoardingStation(station) {
  return getBoardingStationScore(station) >= 70;
}
