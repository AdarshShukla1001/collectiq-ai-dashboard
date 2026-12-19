import type { Contact, Relationship } from '@/types/assistant';

export interface Command {
  contactIds: string[];
  goal: string;
}

// "all vendors", "every supplier": a whole group instead of names.
const GROUPS: [RegExp, Relationship][] = [
  [/\b(?:all|every|each)(?: of)?(?: my| our| the)? (?:vendor|supplier)s?\b/i, 'vendor'],
  [/\b(?:all|every|each)(?: of)?(?: my| our| the)? (?:customer|client)s?\b/i, 'customer'],
  [/\b(?:all|every|each)(?: of)?(?: my| our| the)? investors?\b/i, 'investor'],
  [/\b(?:all|every|each)(?: of)?(?: my| our| the)? candidates?\b/i, 'candidate'],
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wholeWord = (text: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(text)}(?![\\p{L}\\p{N}])`, 'iu');
const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Works out who a spoken or typed request is about, by looking for saved names. It never
 * places a call: the founder checks the form first. A first name shared by two contacts is
 * left out, so they choose rather than ring the wrong one.
 */
export function readCommand(text: string, contacts: Contact[]): Command {
  const request = text.trim().replace(/\s+/g, ' ');

  for (const [pattern, relationship] of GROUPS) {
    if (!pattern.test(request)) continue;
    const contactIds = contacts.filter((contact) => contact.relationship === relationship).map((contact) => contact.id);
    if (contactIds.length) return { contactIds, goal: capitalise(request.replace(pattern, 'them')) };
  }

  const found: { id: string; words: string }[] = [];
  for (const contact of contacts) {
    const first = contact.name.split(/\s+/)[0];
    const shared = contacts.some((other) => other !== contact && other.name.split(/\s+/)[0].toLowerCase() === first.toLowerCase());
    const words = [contact.name, contact.company, shared ? null : first].find((name) => name && wholeWord(name).test(request));
    if (words) found.push({ id: contact.id, words });
  }

  const contactIds = found.map((person) => person.id);
  if (found.length < 2) {
    // "Call Rahul and ask when…" becomes "Ask when…". The form already says who.
    const name = found[0] && escape(found[0].words);
    const goal = name
      ? request.replace(new RegExp(`^(?:please )?(?:call|ring|phone) ${name}(?: and| to|,)+ (?=\\S)`, 'iu'), '')
      : request;
    return { contactIds, goal: capitalise(goal) };
  }

  // Everyone hears the same goal, so it must not tell them who else is being asked.
  const anyone = found.map((person) => escape(person.words)).sort((a, b) => b.length - a.length).join('|');
  const list = new RegExp(`(?:${anyone})(?:(?:\\s*,\\s*|\\s+)(?:(?:and|or|&)\\s+)?(?:${anyone}))*(?![\\p{L}\\p{N}])`, 'giu');
  return { contactIds, goal: capitalise(request.replace(list, 'them')) };
}
