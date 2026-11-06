// Legacy Font Converter for Telugu Print Journalism.
// Converts non-Unicode ASCII glyph encodings used in Adobe InDesign / PageMaker
// (Anu Script Telugu 7.0, Shree-Lipi, Modular Telugu) into standard UTF-8 Unicode.

// Anu Script 7.0 / Shree-Lipi mapping table
const ANU_TO_UNICODE_MAP: Record<string, string> = {
  // Vowels
  "A": "అ", "B": "ఆ", "C": "ఇ", "D": "ఈ", "E": "ఉ", "F": "ఊ",
  "G": "ఋ", "H": "ఎ", "I": "ఏ", "J": "ఐ", "K": "ఒ", "L": "ఓ", "M": "ఔ",
  "N": "అం", "O": "అః",

  // Consonants
  "P": "క", "Q": "ఖ", "R": "గ", "S": "ఘ", "T": "ఙ",
  "U": "చ", "V": "ఛ", "W": "జ", "X": "ఝ", "Y": "ఞ",
  "Z": "ట", "a": "ఠ", "b": "డ", "c": "ఢ", "d": "ణ",
  "e": "త", "f": "థ", "g": "ద", "h": "ధ", "i": "న",
  "j": "ప", "k": "ఫ", "l": "బ", "m": "భ", "n": "మ",
  "o": "య", "p": "ర", "q": "ల", "r": "వ", "s": "శ",
  "t": "ష", "u": "స", "v": "హ", "w": "ళ", "x": "క్ష", "y": "ఱ",

  // Matras / Vowel signs
  "~": "్",
  "`": "ా",
  "!": "ి",
  "@": "ీ",
  "#": "ు",
  "$": "ూ",
  "%": "ృ",
  "^": "ె",
  "&": "ే",
  "*": "ై",
  "(": "ొ",
  ")": "ో",
  "-": "ౌ",
  "+": "ం",
  ":": "ః",
};

/**
 * Converts legacy Anu Script / Shree-Lipi Telugu font text into standard Unicode Telugu.
 */
export function convertAnuToUnicode(legacyText: string): string {
  if (!legacyText) return "";

  let result = "";
  let i = 0;

  while (i < legacyText.length) {
    const char = legacyText[i];
    if (ANU_TO_UNICODE_MAP[char]) {
      result += ANU_TO_UNICODE_MAP[char];
    } else {
      result += char;
    }
    i++;
  }

  // Post-processing to normalize conjuncts where virama precedes vowel sign
  return result
    .replace(/్([ా-ౌ])/g, "$1")
    .replace(/ంం/g, "ం")
    .normalize("NFC");
}

/**
 * Detects if a text contains legacy non-Unicode Telugu font characters
 */
export function isLegacyTeluguFont(text: string): boolean {
  if (!text) return false;
  // Non-Unicode Telugu pasted text often contains high density of specific ASCII symbols
  const legacyMarkers = /[~`!@#$%^&*()_+]{3,}/;
  return legacyMarkers.test(text);
}

