import type {
  FocusSession,
  Routine,
  RoutineActivity,
  RoutineCategory,
  RoutineFocusMethod,
  RoutineHistoryEntry,
  RoutineStatus,
  RoutineTemplate,
  Subject,
} from '../types';
import { formatDurationCompact, formatTimeDisplay, generateId, timeToMinutes } from '../utils';

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]; // Sun..Sat
export const WEEKDAYS = [1, 2, 3, 4, 5];
export const WEEKENDS = [0, 6];
export const DAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_FULL_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const DEFAULT_PRIORITY_ORDER: RoutineCategory[] = [
  'sleep',
  'commitment',
  'travel',
  'morning',
  'meal',
  'study',
  'exercise',
  'personal',
  'flexible',
  'break',
];

export const CATEGORY_META: Record<
  RoutineCategory,
  { label: string; color: string; tint: string; darkColor: string; darkTint: string; defaultMinutes: number; defaultFixed: boolean }
> = {
  sleep: {
    label: 'Sleep',
    color: '#4636A3',
    tint: '#E7E3FA',
    darkColor: '#B7A5F5',
    darkTint: '#221C42',
    defaultMinutes: 450,
    defaultFixed: true,
  },
  morning: {
    label: 'Morning',
    color: '#146E66',
    tint: '#DFF3F0',
    darkColor: '#7FD4C6',
    darkTint: '#152E2C',
    defaultMinutes: 30,
    defaultFixed: false,
  },
  commitment: {
    label: 'Fixed',
    color: '#A83E62',
    tint: '#FCE6EE',
    darkColor: '#F2A8BE',
    darkTint: '#391E2A',
    defaultMinutes: 60,
    defaultFixed: true,
  },
  travel: {
    label: 'Travel',
    color: '#6B5A7A',
    tint: '#EFEAF3',
    darkColor: '#CBB8DB',
    darkTint: '#2A2334',
    defaultMinutes: 25,
    defaultFixed: true,
  },
  meal: {
    label: 'Meal',
    color: '#9D6A1A',
    tint: '#FBF0DC',
    darkColor: '#E6C782',
    darkTint: '#312817',
    defaultMinutes: 30,
    defaultFixed: true,
  },
  study: {
    label: 'Study',
    color: '#5E4CC4',
    tint: '#ECE9FD',
    darkColor: '#A99AF5',
    darkTint: '#28224A',
    defaultMinutes: 90,
    defaultFixed: false,
  },
  exercise: {
    label: 'Exercise',
    color: '#1E7A5D',
    tint: '#DCF2EA',
    darkColor: '#7AD6B3',
    darkTint: '#17302A',
    defaultMinutes: 45,
    defaultFixed: false,
  },
  personal: {
    label: 'Personal',
    color: '#2C629C',
    tint: '#E2EEFC',
    darkColor: '#9AC6F0',
    darkTint: '#19293D',
    defaultMinutes: 45,
    defaultFixed: false,
  },
  break: {
    label: 'Break',
    color: '#B35534',
    tint: '#FCECE5',
    darkColor: '#F0B498',
    darkTint: '#37231C',
    defaultMinutes: 15,
    defaultFixed: false,
  },
  flexible: {
    label: 'Flexible',
    color: '#5D5876',
    tint: '#EEECF7',
    darkColor: '#B8B2CE',
    darkTint: '#242038',
    defaultMinutes: 30,
    defaultFixed: false,
  },
};

// =============================================================================
// TIME HELPERS (Overnight-safe)
// =============================================================================

export function minutesToHHMM(totalMinutes: number): string {
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesHHMM(hhmm: string, mins: number): string {
  return minutesToHHMM(timeToMinutes(hhmm) + mins);
}

export function computeDurationMinutes(startTime: string, endTime: string): number {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  let diff = end - start;
  if (diff <= 0) diff += 1440;
  return diff;
}

export function computeSleepDurationMinutes(sleepTime: string, wakeTime: string): number {
  return computeDurationMinutes(sleepTime, wakeTime);
}

export function getDayOfWeekFromDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

export function getWakeSleepForDay(routine: Routine, dayOfWeek: number): { wakeTime: string; sleepTime: string } {
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  if (!routine.sameEveryDay && isWeekend) {
    return {
      wakeTime: routine.weekendWakeTime || routine.wakeTime,
      sleepTime: routine.weekendSleepTime || routine.sleepTime,
    };
  }
  return { wakeTime: routine.wakeTime, sleepTime: routine.sleepTime };
}

export function getActivityStatusForDate(activity: RoutineActivity, dateStr: string): RoutineStatus {
  return activity.statusOverrides?.[dateStr] ?? 'pending';
}

export function getActivitiesForDay(routine: Routine, dayOfWeek: number): RoutineActivity[] {
  return routine.activities
    .filter((a) => !a.days || a.days.length === 0 || a.days.includes(dayOfWeek))
    .slice()
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}

// =============================================================================
// BUILT-IN ROUTINE TEMPLATES
// =============================================================================

function tplAct(
  title: string,
  category: RoutineCategory,
  startTime: string,
  endTime: string,
  fixed: boolean,
  priority: 1 | 2 | 3,
  days: number[] = ALL_DAYS,
  extra?: Partial<RoutineActivity>
): RoutineActivity {
  return {
    id: generateId(),
    title,
    category,
    startTime,
    endTime,
    durationMinutes: computeDurationMinutes(startTime, endTime),
    fixed,
    priority,
    days,
    ...extra,
  };
}

export const BUILTIN_ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    id: 'tpl-school-day',
    name: 'Balanced School Day',
    description: 'Wake 6:00 AM · Morning revision · School · Evening deep study · Sleep 10:30 PM',
    kind: 'school',
    routine: {
      name: 'Balanced School Day',
      wakeTime: '06:00',
      sleepTime: '22:30',
      sameEveryDay: false,
      weekendWakeTime: '07:30',
      weekendSleepTime: '23:00',
      dailyStudyGoalMinutes: 240,
      priorityOrder: [...DEFAULT_PRIORITY_ORDER],
      activities: [
        tplAct('Freshen up & Stretch', 'morning', '06:00', '06:30', false, 2),
        tplAct('Morning Revision', 'study', '06:30', '07:30', false, 1, WEEKDAYS, { focusMethod: '50/15' }),
        tplAct('Breakfast & Get Ready', 'meal', '07:30', '08:00', true, 1),
        tplAct('School / College', 'commitment', '08:30', '14:00', true, 1, WEEKDAYS, { travelMinutes: 20 }),
        tplAct('Lunch & Rest', 'meal', '14:15', '15:00', true, 1),
        tplAct('Outdoor Play / Exercise', 'exercise', '16:30', '17:30', false, 2),
        tplAct('Evening Study Block', 'study', '18:00', '20:30', false, 1, ALL_DAYS, { focusMethod: '50/15' }),
        tplAct('Dinner & Family Time', 'meal', '20:30', '21:15', true, 1),
        tplAct('Light Recap & Next Day Prep', 'study', '21:15', '22:00', false, 2, ALL_DAYS, { focusMethod: '25/5' }),
      ],
    },
  },
  {
    id: 'tpl-exam-sprint',
    name: 'Exam Sprint Day',
    description: 'Wake 5:00 AM · Three focused study blocks · Built-in breaks & exercise · Sleep 10:00 PM',
    kind: 'exam',
    routine: {
      name: 'Exam Sprint Day',
      wakeTime: '05:00',
      sleepTime: '22:00',
      sameEveryDay: true,
      dailyStudyGoalMinutes: 480,
      priorityOrder: [...DEFAULT_PRIORITY_ORDER],
      activities: [
        tplAct('Freshen up & Hydrate', 'morning', '05:00', '05:30', false, 2),
        tplAct('Morning Deep Study', 'study', '05:30', '08:30', false, 1, ALL_DAYS, { focusMethod: '50/15' }),
        tplAct('Breakfast & Short Walk', 'meal', '08:30', '09:15', true, 1),
        tplAct('Problem Solving / Mock Practice', 'study', '09:30', '12:30', false, 1, ALL_DAYS, { focusMethod: '50/15' }),
        tplAct('Lunch & Power Nap', 'meal', '12:30', '13:45', true, 1),
        tplAct('Active Revision & Flashcards', 'study', '14:00', '16:00', false, 1, ALL_DAYS, { focusMethod: '25/5' }),
        tplAct('Sports / Exercise', 'exercise', '16:30', '17:30', false, 2),
        tplAct('Evening Study & Weak Topics', 'study', '18:00', '20:00', false, 1, ALL_DAYS, { focusMethod: '50/15' }),
        tplAct('Dinner & Wind Down', 'meal', '20:00', '21:00', true, 1),
        tplAct('Formula / Key Points Review', 'study', '21:00', '21:45', false, 2, ALL_DAYS, { focusMethod: '25/5' }),
      ],
    },
  },
  {
    id: 'tpl-light-day',
    name: 'Light Study & Recovery',
    description: 'Relaxed pace · 2.5h focused study · Exercise, hobbies, and family time',
    kind: 'light',
    routine: {
      name: 'Light Study & Recovery',
      wakeTime: '07:00',
      sleepTime: '22:30',
      sameEveryDay: true,
      dailyStudyGoalMinutes: 150,
      priorityOrder: [...DEFAULT_PRIORITY_ORDER],
      activities: [
        tplAct('Slow Morning & Breakfast', 'meal', '07:00', '08:15', false, 2),
        tplAct('Focused Study Block', 'study', '09:00', '11:00', false, 1, ALL_DAYS, { focusMethod: '25/5' }),
        tplAct('Lunch & Break', 'meal', '12:30', '13:30', true, 1),
        tplAct('Hobbies / Reading', 'personal', '15:00', '16:30', false, 3),
        tplAct('Walk / Exercise', 'exercise', '17:00', '18:00', false, 2),
        tplAct('Quick Revision', 'study', '18:30', '19:00', false, 2, ALL_DAYS, { focusMethod: '25/5' }),
        tplAct('Dinner & Family Time', 'meal', '20:00', '21:15', true, 1),
      ],
    },
  },
  {
    id: 'tpl-weekend',
    name: 'Weekend Reset',
    description: 'Sleep in slightly · Catch-up study · Weekly review · Personal time',
    kind: 'weekend',
    routine: {
      name: 'Weekend Reset',
      wakeTime: '07:30',
      sleepTime: '23:00',
      sameEveryDay: true,
      dailyStudyGoalMinutes: 210,
      priorityOrder: [...DEFAULT_PRIORITY_ORDER],
      activities: [
        tplAct('Morning Routine & Breakfast', 'morning', '07:30', '08:30', false, 2),
        tplAct('Weekly Catch-Up Study', 'study', '09:30', '12:00', false, 1, WEEKENDS, { focusMethod: '50/15' }),
        tplAct('Lunch & Relax', 'meal', '12:30', '13:45', true, 1, WEEKENDS),
        tplAct('Outdoor / Sports / Friends', 'exercise', '16:00', '17:30', false, 2, WEEKENDS),
        tplAct('Plan Next Week & Light Review', 'study', '18:30', '19:30', false, 2, WEEKENDS, { focusMethod: '25/5' }),
        tplAct('Dinner & Movie / Family Time', 'personal', '20:00', '22:00', false, 3, WEEKENDS),
      ],
    },
  },
];

// =============================================================================
// NATURAL-LANGUAGE ROUTINE PARSER (English + Hindi/Hinglish)
// =============================================================================

export interface ParsedRoutineResult {
  wakeTime?: string;
  sleepTime?: string;
  activities: RoutineActivity[];
  clarifications: string[];
  extractedCount: number;
}

function parseSingleTime(
  hourRaw: string,
  minRaw: string | undefined,
  meridiemRaw: string | undefined,
  context: string
): string | null {
  let hour = Number(hourRaw);
  const minute = minRaw ? Number(minRaw) : 0;
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59 || hour < 0 || hour > 24) {
    return null;
  }

  const ctx = context.toLowerCase();
  const mer = (meridiemRaw || '').toLowerCase().replace(/\./g, '');

  if (mer === 'pm') {
    if (hour < 12) hour += 12;
  } else if (mer === 'am') {
    if (hour === 12) hour = 0;
  } else if (hour <= 12) {
    // Infer AM/PM thoughtfully from Hindi/English context words
    const isNightOrEvening =
      /(sleep|sota|sone|dinner|night|raat|evening|shaam|sham|play|khel|tuition|coaching|gym|walk)/.test(ctx);
    const isAfternoon = /(lunch|afternoon|dopahar|pick\s*up|school\s*off|nap)/.test(ctx);
    const isMorning = /(wake|uthta|uth|morning|subah|breakfast|nashta|freshen|bath|naha)/.test(ctx);

    if (isMorning) {
      if (hour === 12) hour = 0;
    } else if (isAfternoon && hour >= 1 && hour <= 6) {
      hour += 12;
    } else if (isNightOrEvening && hour >= 1 && hour <= 11) {
      // Sleep at 10 -> 22:00, Sleep at 12 -> 00:00
      if (hour >= 4 || /(sleep|sota|sone|dinner|raat)/.test(ctx)) {
        hour += 12;
      }
    } else if (isNightOrEvening && hour === 12 && /(sleep|sota|sone|raat)/.test(ctx)) {
      hour = 0;
    }
  }

  if (hour === 24) hour = 0;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function classifyActivity(text: string): { category: RoutineCategory; fixed: boolean; priority: 1 | 2 | 3; defaultMinutes: number } {
  const t = text.toLowerCase();
  if (/(study|padhai|padh|revise|revision|homework|practice|accounts|math|physics|chemistry|bio|english|history|coding|exam|mock|read)/.test(t)) {
    return { category: 'study', fixed: false, priority: 1, defaultMinutes: 90 };
  }
  if (/(school|college|office|class|lecture|tuition|coaching|pick\s*up|drop|brother|appointment|family\s*responsib|meeting)/.test(t)) {
    return { category: 'commitment', fixed: true, priority: 1, defaultMinutes: 60 };
  }
  if (/(commute|travel|bus|train|drive|ride)/.test(t)) {
    return { category: 'travel', fixed: true, priority: 1, defaultMinutes: 30 };
  }
  if (/(lunch|dinner|breakfast|nashta|khana|meal|eat|chai|snack|tiffin)/.test(t)) {
    return { category: 'meal', fixed: true, priority: 1, defaultMinutes: 30 };
  }
  if (/(freshen|bath|shower|naha|brush|get\s*ready|meditat|yoga|pray|pooja|namaz)/.test(t)) {
    return { category: 'morning', fixed: false, priority: 2, defaultMinutes: 30 };
  }
  if (/(exercise|workout|gym|run|jog|walk|play|khel|sport|cricket|football|badminton|cycle)/.test(t)) {
    return { category: 'exercise', fixed: false, priority: 2, defaultMinutes: 45 };
  }
  if (/(break|rest|nap|relax|aaram)/.test(t)) {
    return { category: 'break', fixed: false, priority: 2, defaultMinutes: 20 };
  }
  if (/(movie|tv|game|hobby|music|friends|family|hangout|entertainment)/.test(t)) {
    return { category: 'personal', fixed: false, priority: 3, defaultMinutes: 45 };
  }
  return { category: 'flexible', fixed: false, priority: 2, defaultMinutes: 45 };
}

function cleanActivityTitle(clause: string, subjects?: Subject[]): { title: string; subjectId?: string } {
  let s = clause
    .replace(/^(and|then|after that|also|phir|uske baad|main|mai|i)\s+/i, '')
    .replace(/\b(from|between|at|around|se|tak|baje|to|until|till|for)\b\s*\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?/gi, '')
    .replace(/\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\s*(?:to|[-–—]|se|tak)?\s*(?:\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)?/gi, '')
    .replace(/\b(for\s+)?\d+\s*(?:min(?:ute)?s?|hr?s?|hours?|ghante?)\b/gi, '')
    .replace(/\b(subah|shaam|sham|raat|dopahar|morning|afternoon|evening|night|daily|every\s*day|roj|roz|again|have|do|go|take|karta|karti|hu|hoon)\b/gi, '')
    .replace(/^(i\s+|at\s+|then\s+|and\s+)/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[,.:;\-\s]+|[,.:;\-\s]+$/g, '')
    .trim();

  if (!s) {
    if (/padhai|study/i.test(clause)) s = 'Study session';
    else if (/nashta|breakfast/i.test(clause)) s = 'Breakfast';
    else if (/lunch/i.test(clause)) s = 'Lunch';
    else if (/dinner/i.test(clause)) s = 'Dinner';
    else if (/khel|play/i.test(clause)) s = 'Outdoor play';
    else if (/exercise|gym|walk/i.test(clause)) s = 'Exercise';
    else s = clause.trim().slice(0, 40);
  }

  const lower = clause.toLowerCase();
  let subjectId: string | undefined;
  if (subjects) {
    const matched = subjects.find((subj) => lower.includes(subj.name.toLowerCase()));
    if (matched) subjectId = matched.id;
  }

  // Capitalize first letter
  const title = s.charAt(0).toUpperCase() + s.slice(1);
  return { title, subjectId };
}

function parseExplicitDuration(text: string): number | null {
  const hrMin = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|ghante?)/i);
  const minMatch = text.match(/(\d+)\s*(?:m|min|mins|minute|minutes)/i);
  let total = 0;
  if (hrMin) total += Math.round(Number(hrMin[1]) * 60);
  if (minMatch) total += Number(minMatch[1]);
  return total >= 10 && total <= 720 ? total : null;
}

export function parseNaturalRoutine(
  input: string,
  subjects?: Subject[]
): ParsedRoutineResult {
  const rawClauses = input
    .split(/(?:[.!?\n;]+|\band\s+(?=(?:i\s+)?(?:sleep|sota|study|have|play|eat|go|pick|exercise|walk|freshen)))/i)
    .map((c) => c.trim())
    .filter(Boolean);

  let wakeTime: string | undefined;
  let sleepTime: string | undefined;
  const activities: RoutineActivity[] = [];
  const clarifications: string[] = [];

  // Time range regex supporting English & Hindi ("7 AM to 12 PM", "7-9 pm", "7 se 9 baje")
  const rangeRegex =
    /(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:to|[-–—]|se|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:baje|tak)?/i;
  const singleTimeRegex =
    /(?:at|around|subah|shaam|sham|raat|dopahar)?\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|baje)\b/i;
  const bareColonTimeRegex = /\b(\d{1,2}):(\d{2})\b/;

  let lastEndMinutes: number | null = null;

  for (const clause of rawClauses) {
    const lower = clause.toLowerCase();

    // Detect days scope if specified
    let days: number[] = ALL_DAYS;
    if (/(weekday|school\s*day|mon(?:day)?\s*to\s*fri)/i.test(lower)) days = WEEKDAYS;
    else if (/(weekend|sat(?:urday)?\s*and\s*sun)/i.test(lower)) days = WEEKENDS;
    else {
      const dayMatches: number[] = [];
      DAY_FULL_LABELS.forEach((full, idx) => {
        if (lower.includes(full.toLowerCase()) || new RegExp(`\\b${DAY_SHORT_LABELS[idx].toLowerCase()}\\b`).test(lower)) {
          dayMatches.push(idx);
        }
      });
      if (dayMatches.length > 0) days = Array.from(new Set(dayMatches));
    }

    // Check wake-up statement
    if (/(wake\s*up|waking\s*up|get\s*up|uthta|uthti|uth\s*jata)/.test(lower)) {
      const m = clause.match(singleTimeRegex) || clause.match(bareColonTimeRegex);
      if (m) {
        const parsed = parseSingleTime(m[1], m[2], m[3], `${clause} morning`);
        if (parsed) {
          wakeTime = parsed;
          lastEndMinutes = timeToMinutes(parsed);
        }
      } else {
        clarifications.push(`What time do you wake up? ("${clause}")`);
      }
      continue;
    }

    // Check sleep statement
    if (/(go\s*to\s*(?:sleep|bed)|\bsleep\b|bedtime|sota|soti|sone)/.test(lower) && !/nap/.test(lower)) {
      const m = clause.match(singleTimeRegex) || clause.match(bareColonTimeRegex);
      if (m) {
        const parsed = parseSingleTime(m[1], m[2], m[3], `${clause} night`);
        if (parsed) sleepTime = parsed;
      } else {
        clarifications.push(`What time do you go to sleep? ("${clause}")`);
      }
      continue;
    }

    // Check time range
    const rangeMatch = clause.match(rangeRegex);
    if (rangeMatch) {
      const endMer = rangeMatch[6];
      const startMer = rangeMatch[3] || (endMer && Number(rangeMatch[1]) <= Number(rangeMatch[4]) ? endMer : undefined);
      const startTime = parseSingleTime(rangeMatch[1], rangeMatch[2], startMer, clause);
      const endTime = parseSingleTime(rangeMatch[4], rangeMatch[5], endMer || startMer, clause);
      if (startTime && endTime) {
        const { category, fixed, priority } = classifyActivity(clause);
        const { title, subjectId } = cleanActivityTitle(clause, subjects);
        const durationMinutes = computeDurationMinutes(startTime, endTime);
        activities.push({
          id: generateId(),
          title,
          category,
          startTime,
          endTime,
          durationMinutes,
          fixed,
          priority,
          days,
          subjectId,
          focusMethod: category === 'study' ? '50/15' : undefined,
        });
        lastEndMinutes = timeToMinutes(endTime);
        continue;
      }
    }

    // Check single time point ("lunch at 12:30", "at 1 PM I pick up my brother")
    const singleMatch = clause.match(singleTimeRegex) || clause.match(bareColonTimeRegex);
    if (singleMatch) {
      const startTime = parseSingleTime(singleMatch[1], singleMatch[2], singleMatch[3], clause);
      if (startTime) {
        const { category, fixed, priority, defaultMinutes } = classifyActivity(clause);
        const durationMinutes = parseExplicitDuration(clause) ?? defaultMinutes;
        const endTime = addMinutesHHMM(startTime, durationMinutes);
        const { title, subjectId } = cleanActivityTitle(clause, subjects);
        activities.push({
          id: generateId(),
          title,
          category,
          startTime,
          endTime,
          durationMinutes,
          fixed,
          priority,
          days,
          subjectId,
          focusMethod: category === 'study' ? '25/5' : undefined,
        });
        lastEndMinutes = timeToMinutes(endTime);
        continue;
      }
    }

    // Time-less activity (e.g., "I freshen up and exercise")
    const subParts = clause.split(/\band\b|,/i).map((p) => p.trim()).filter((p) => p.length >= 3);
    for (const part of subParts) {
      if (/(wake|uthta|sleep|sota)/i.test(part)) continue;
      const { category, fixed, priority, defaultMinutes } = classifyActivity(part);
      if (fixed) {
        clarifications.push(`What time is "${part}"? Fixed commitments need an exact time.`);
        continue;
      }
      const durationMinutes = parseExplicitDuration(part) ?? defaultMinutes;
      const fallbackStart = lastEndMinutes !== null ? minutesToHHMM(lastEndMinutes) : wakeTime || '07:00';
      const endTime = addMinutesHHMM(fallbackStart, durationMinutes);
      const { title, subjectId } = cleanActivityTitle(part, subjects);
      activities.push({
        id: generateId(),
        title,
        category,
        startTime: fallbackStart,
        endTime,
        durationMinutes,
        fixed: false,
        priority,
        days,
        subjectId,
        note: 'Placed sequentially — please review exact time.',
      });
      lastEndMinutes = timeToMinutes(endTime);
    }
  }

  activities.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  return {
    wakeTime,
    sleepTime,
    activities,
    clarifications,
    extractedCount: activities.length,
  };
}

// =============================================================================
// INTELLIGENT SCHEDULING ENGINE (Conflict detection, buffers, free time)
// =============================================================================

export interface TimelineSlot {
  id: string;
  kind: 'activity' | 'free' | 'buffer' | 'sleep';
  title: string;
  startTime: string;
  endTime: string;
  startMin: number; // offset from midnight (can exceed 1440 for overnight)
  endMin: number;
  durationMinutes: number;
  activity?: RoutineActivity;
  conflictWithIds?: string[];
  bufferType?: 'prep' | 'travel';
}

export interface ScheduleConflict {
  id: string;
  activityAId: string;
  activityBId: string;
  activityATitle: string;
  activityBTitle: string;
  overlapMinutes: number;
  message: string;
}

export interface RoutineScheduleResult {
  dayOfWeek: number;
  wakeTime: string;
  sleepTime: string;
  sleepMinutes: number;
  awakeMinutes: number;
  plannedStudyMinutes: number;
  scheduledMinutes: number;
  freeMinutes: number;
  slots: TimelineSlot[];
  activities: RoutineActivity[];
  conflicts: ScheduleConflict[];
  unscheduled: { activity: RoutineActivity; reason: string }[];
  status: 'ok' | 'conflicts' | 'overloaded';
}

function toDayOffset(hhmm: string, wakeMin: number): number {
  const m = timeToMinutes(hhmm);
  return m < wakeMin - 180 ? m + 1440 : m;
}

export function buildRoutineSchedule(
  routine: Routine,
  dayOfWeek: number
): RoutineScheduleResult {
  const { wakeTime, sleepTime } = getWakeSleepForDay(routine, dayOfWeek);
  const wakeMin = timeToMinutes(wakeTime);
  let sleepMin = timeToMinutes(sleepTime);
  if (sleepMin <= wakeMin) sleepMin += 1440;

  const awakeMinutes = sleepMin - wakeMin;
  const sleepMinutes = 1440 - awakeMinutes;

  const dayActivities = getActivitiesForDay(routine, dayOfWeek);
  const priorityRank = new Map(
    (routine.priorityOrder.length > 0 ? routine.priorityOrder : DEFAULT_PRIORITY_ORDER).map((cat, idx) => [cat, idx])
  );

  // Convert activities into timeline ranges including optional prep & travel buffers
  const mapped = dayActivities.map((act) => {
    const startMin = toDayOffset(act.startTime, wakeMin);
    let endMin = toDayOffset(act.endTime, wakeMin);
    if (endMin <= startMin) endMin += Math.max(15, act.durationMinutes);
    const prep = Math.max(0, act.prepMinutes ?? 0);
    const travel = Math.max(0, act.travelMinutes ?? 0);
    return {
      activity: act,
      startMin,
      endMin,
      effectiveStart: startMin - prep - travel,
      prep,
      travel,
      rank: priorityRank.get(act.category) ?? 99,
    };
  });

  mapped.sort((a, b) => a.startMin - b.startMin || a.rank - b.rank || a.activity.priority - b.activity.priority);

  // Detect conflicts between activities (never delete or shorten meals/sleep/fixed!)
  const conflicts: ScheduleConflict[] = [];
  const conflictMap = new Map<string, Set<string>>();
  for (let i = 0; i < mapped.length; i++) {
    for (let j = i + 1; j < mapped.length; j++) {
      const a = mapped[i];
      const b = mapped[j];
      const overlapStart = Math.max(a.startMin, b.startMin);
      const overlapEnd = Math.min(a.endMin, b.endMin);
      if (overlapStart < overlapEnd) {
        const overlapMinutes = overlapEnd - overlapStart;
        conflicts.push({
          id: `${a.activity.id}-${b.activity.id}`,
          activityAId: a.activity.id,
          activityBId: b.activity.id,
          activityATitle: a.activity.title,
          activityBTitle: b.activity.title,
          overlapMinutes,
          message: `"${a.activity.title}" overlaps "${b.activity.title}" by ${overlapMinutes} min.`,
        });
        if (!conflictMap.has(a.activity.id)) conflictMap.set(a.activity.id, new Set());
        if (!conflictMap.has(b.activity.id)) conflictMap.set(b.activity.id, new Set());
        conflictMap.get(a.activity.id)!.add(b.activity.id);
        conflictMap.get(b.activity.id)!.add(a.activity.id);
      }
    }
  }

  // Flag activities outside awake window (sleep overlap / insufficient day time)
  const unscheduled: { activity: RoutineActivity; reason: string }[] = [];
  for (const item of mapped) {
    if (item.endMin > sleepMin + 5) {
      unscheduled.push({
        activity: item.activity,
        reason: `Extends past sleep time (${formatTimeDisplay(sleepTime)}). Move earlier or adjust sleep.`,
      });
    } else if (item.startMin < wakeMin - 5) {
      unscheduled.push({
        activity: item.activity,
        reason: `Scheduled before wake time (${formatTimeDisplay(wakeTime)}).`,
      });
    }
  }

  // Build chronological timeline slots with prep/travel buffers & free-time gaps
  const slots: TimelineSlot[] = [];
  let cursor = wakeMin;
  let scheduledMinutes = 0;
  let plannedStudyMinutes = 0;

  for (const item of mapped) {
    const preBufferTotal = item.prep + item.travel;
    const blockStart = item.startMin - preBufferTotal;

    if (blockStart > cursor && blockStart - cursor >= 15) {
      slots.push({
        id: `free-${cursor}-${blockStart}`,
        kind: 'free',
        title: 'Free time',
        startTime: minutesToHHMM(cursor),
        endTime: minutesToHHMM(blockStart),
        startMin: cursor,
        endMin: blockStart,
        durationMinutes: blockStart - cursor,
      });
    }

    if (item.prep > 0) {
      const pStart = item.startMin - item.travel - item.prep;
      const pEnd = pStart + item.prep;
      slots.push({
        id: `prep-${item.activity.id}`,
        kind: 'buffer',
        bufferType: 'prep',
        title: `Prep for ${item.activity.title}`,
        startTime: minutesToHHMM(pStart),
        endTime: minutesToHHMM(pEnd),
        startMin: pStart,
        endMin: pEnd,
        durationMinutes: item.prep,
        activity: item.activity,
      });
    }

    if (item.travel > 0) {
      const tStart = item.startMin - item.travel;
      slots.push({
        id: `travel-${item.activity.id}`,
        kind: 'buffer',
        bufferType: 'travel',
        title: `Travel to ${item.activity.title}`,
        startTime: minutesToHHMM(tStart),
        endTime: minutesToHHMM(item.startMin),
        startMin: tStart,
        endMin: item.startMin,
        durationMinutes: item.travel,
        activity: item.activity,
      });
    }

    const dur = item.endMin - item.startMin;
    scheduledMinutes += dur;
    if (item.activity.category === 'study') plannedStudyMinutes += dur;

    slots.push({
      id: item.activity.id,
      kind: 'activity',
      title: item.activity.title,
      startTime: item.activity.startTime,
      endTime: item.activity.endTime,
      startMin: item.startMin,
      endMin: item.endMin,
      durationMinutes: dur,
      activity: item.activity,
      conflictWithIds: conflictMap.has(item.activity.id)
        ? Array.from(conflictMap.get(item.activity.id)!)
        : undefined,
    });

    if (item.endMin > cursor) cursor = item.endMin;
  }

  if (sleepMin > cursor && sleepMin - cursor >= 15) {
    slots.push({
      id: `free-${cursor}-${sleepMin}`,
      kind: 'free',
      title: 'Free time / Wind down',
      startTime: minutesToHHMM(cursor),
      endTime: minutesToHHMM(sleepMin),
      startMin: cursor,
      endMin: sleepMin,
      durationMinutes: sleepMin - cursor,
    });
  }

  // Add sleep slot at the end of the 24-hour cycle
  slots.push({
    id: `sleep-${dayOfWeek}`,
    kind: 'sleep',
    title: 'Sleep',
    startTime: sleepTime,
    endTime: wakeTime,
    startMin: sleepMin,
    endMin: sleepMin + sleepMinutes,
    durationMinutes: sleepMinutes,
  });

  const freeMinutes = Math.max(0, awakeMinutes - scheduledMinutes);
  const status: RoutineScheduleResult['status'] =
    unscheduled.length > 0 ? 'overloaded' : conflicts.length > 0 ? 'conflicts' : 'ok';

  return {
    dayOfWeek,
    wakeTime,
    sleepTime,
    sleepMinutes,
    awakeMinutes,
    plannedStudyMinutes,
    scheduledMinutes,
    freeMinutes,
    slots,
    activities: dayActivities,
    conflicts,
    unscheduled,
    status,
  };
}

// Move an activity & intelligently push overlapping FLEXIBLE activities (never touches fixed!)
export function moveActivityAndReflow(
  routine: Routine,
  activityId: string,
  newStartTime: string,
  dayOfWeek: number
): { routine: Routine; reflowedIds: string[]; fixedConflictTitles: string[] } {
  const target = routine.activities.find((a) => a.id === activityId);
  if (!target) return { routine, reflowedIds: [], fixedConflictTitles: [] };

  const newDuration = target.durationMinutes || computeDurationMinutes(target.startTime, target.endTime);
  const newEndTime = addMinutesHHMM(newStartTime, newDuration);
  const updated = routine.activities.map((a) =>
    a.id === activityId ? { ...a, startTime: newStartTime, endTime: newEndTime } : a
  );

  const { wakeTime } = getWakeSleepForDay(routine, dayOfWeek);
  const wakeMin = timeToMinutes(wakeTime);
  const movedStart = toDayOffset(newStartTime, wakeMin);
  const movedEnd = movedStart + newDuration;

  const fixedConflictTitles: string[] = [];
  const reflowedIds: string[] = [];

  // Sort day activities chronologically for reflow
  const dayIds = new Set(getActivitiesForDay({ ...routine, activities: updated }, dayOfWeek).map((a) => a.id));
  const occupied: { start: number; end: number; id: string }[] = [{ start: movedStart, end: movedEnd, id: activityId }];

  for (const act of updated) {
    if (act.id === activityId || !dayIds.has(act.id)) continue;
    const s = toDayOffset(act.startTime, wakeMin);
    const e = s + act.durationMinutes;
    if (act.fixed) {
      occupied.push({ start: s, end: e, id: act.id });
      if (s < movedEnd && e > movedStart) fixedConflictTitles.push(act.title);
    }
  }

  occupied.sort((a, b) => a.start - b.start);

  const finalActivities = updated.map((act) => ({ ...act }));
  const flexList = finalActivities
    .filter((a) => a.id !== activityId && !a.fixed && dayIds.has(a.id))
    .sort((a, b) => toDayOffset(a.startTime, wakeMin) - toDayOffset(b.startTime, wakeMin));

  for (const flex of flexList) {
    let s = toDayOffset(flex.startTime, wakeMin);
    const dur = flex.durationMinutes;
    let shifted = false;
    for (let guard = 0; guard < 20; guard++) {
      const hit = occupied.find((o) => s < o.end && s + dur > o.start);
      if (!hit) break;
      s = hit.end + 5; // 5-min breather
      shifted = true;
    }
    if (shifted) {
      flex.startTime = minutesToHHMM(s);
      flex.endTime = minutesToHHMM(s + dur);
      reflowedIds.push(flex.id);
    }
    occupied.push({ start: s, end: s + dur, id: flex.id });
    occupied.sort((a, b) => a.start - b.start);
  }

  return {
    routine: { ...routine, activities: finalActivities, updatedAt: Date.now() },
    reflowedIds,
    fixedConflictTitles,
  };
}

// =============================================================================
// FOCUS CYCLE GENERATOR (Strictly bounded to parent study block!)
// =============================================================================

export interface FocusCycle {
  index: number;
  kind: 'focus' | 'break';
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

export function generateFocusCycles(activity: RoutineActivity): FocusCycle[] {
  const total = Math.max(1, activity.durationMinutes || computeDurationMinutes(activity.startTime, activity.endTime));
  const method: RoutineFocusMethod = activity.focusMethod ?? '50/15';
  if (method === 'stopwatch') {
    return [
      {
        index: 1,
        kind: 'focus',
        startTime: activity.startTime,
        endTime: activity.endTime,
        durationMinutes: total,
      },
    ];
  }

  const focusLen =
    method === '25/5'
      ? 25
      : method === '50/15'
        ? 50
        : Math.max(5, Math.min(180, activity.customFocusMinutes ?? 40));
  const breakLen =
    method === '25/5'
      ? 5
      : method === '50/15'
        ? 15
        : Math.max(2, Math.min(45, activity.customBreakMinutes ?? 10));

  const cycles: FocusCycle[] = [];
  let cursor = timeToMinutes(activity.startTime);
  const hardEnd = cursor + total;
  let idx = 1;

  while (cursor < hardEnd) {
    const fDur = Math.min(focusLen, hardEnd - cursor);
    if (fDur <= 0) break;
    cycles.push({
      index: idx,
      kind: 'focus',
      startTime: minutesToHHMM(cursor),
      endTime: minutesToHHMM(cursor + fDur),
      durationMinutes: fDur,
    });
    cursor += fDur;
    if (cursor < hardEnd) {
      const bDur = Math.min(breakLen, hardEnd - cursor);
      if (bDur >= 2) {
        cycles.push({
          index: idx,
          kind: 'break',
          startTime: minutesToHHMM(cursor),
          endTime: minutesToHHMM(cursor + bDur),
          durationMinutes: bDur,
        });
      }
      cursor += bDur;
    }
    idx += 1;
  }

  return cycles;
}

// =============================================================================
// NATURAL-LANGUAGE MODIFICATION COMMANDS
// =============================================================================

export interface RoutineCommandPreview {
  ok: boolean;
  description: string;
  changesSummary: string[];
  affectedIds: string[];
  proposedRoutine: Routine;
  needsConfirmation: boolean;
  error?: string;
}

export function parseRoutineCommand(
  text: string,
  routine: Routine,
  dayOfWeek: number
): RoutineCommandPreview {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. "Make Sunday lighter" / "Make Saturday lighter"
  if (lower.includes('lighter')) {
    const dayIdx = DAY_FULL_LABELS.findIndex((d) => lower.includes(d.toLowerCase()));
    if (dayIdx >= 0) {
      const dayActs = routine.activities.filter((a) => a.days.includes(dayIdx));
      const trimmed: RoutineActivity[] = [];
      const affectedIds: string[] = [];
      const changes: string[] = [];

      for (const act of dayActs) {
        if (act.category === 'study' && act.durationMinutes > 60) {
          affectedIds.push(act.id);
          // Exclude from target day & add a 60m version for that day only
          const others = act.days.filter((d) => d !== dayIdx);
          if (others.length > 0) trimmed.push({ ...act, days: others });
          const newDur = 60;
          trimmed.push({
            ...act,
            id: generateId(),
            days: [dayIdx],
            durationMinutes: newDur,
            endTime: addMinutesHHMM(act.startTime, newDur),
          });
          changes.push(`Shortened "${act.title}" on ${DAY_FULL_LABELS[dayIdx]} to 60m`);
        } else {
          trimmed.push(act);
        }
      }
      // Keep activities not on dayIdx untouched
      for (const act of routine.activities) {
        if (!act.days.includes(dayIdx)) trimmed.push(act);
      }
      return {
        ok: true,
        description: `Lighten ${DAY_FULL_LABELS[dayIdx]} study load`,
        changesSummary:
          changes.length > 0 ? changes : [`No long study blocks found on ${DAY_FULL_LABELS[dayIdx]}.`],
        affectedIds,
        proposedRoutine: { ...routine, activities: trimmed, updatedAt: Date.now() },
        needsConfirmation: true,
      };
    }
  }

  // 2. "Move <activity> to <time>"
  const moveMatch = clean.match(/move\s+(?:my\s+)?(.+?)\s+(?:to|at)\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
  if (moveMatch) {
    const query = moveMatch[1].trim().toLowerCase();
    const newTime = parseSingleTime(moveMatch[2], moveMatch[3], moveMatch[4], clean);
    if (!newTime) {
      return {
        ok: false,
        description: 'Could not understand the target time.',
        changesSummary: [],
        affectedIds: [],
        proposedRoutine: routine,
        needsConfirmation: false,
        error: 'Try specifying AM or PM, e.g., "Move evening study to 7 PM".',
      };
    }

    const match = routine.activities.find((a) => {
      const t = a.title.toLowerCase();
      if (t.includes(query)) return true;
      const words = query.split(/\s+/).filter((w) => w.length >= 3);
      return words.every((w) => t.includes(w) || a.category.includes(w));
    });

    if (!match) {
      return {
        ok: false,
        description: `No activity matching "${moveMatch[1]}" found.`,
        changesSummary: [],
        affectedIds: [],
        proposedRoutine: routine,
        needsConfirmation: false,
        error: `Try naming an activity from your routine, such as "${routine.activities[0]?.title ?? 'Lunch'}".`,
      };
    }

    const moved = moveActivityAndReflow(routine, match.id, newTime, dayOfWeek);
    const summary = [
      `Move "${match.title}" from ${formatTimeDisplay(match.startTime)} to ${formatTimeDisplay(newTime)}`,
    ];
    if (moved.reflowedIds.length > 0) {
      summary.push(`Auto-adjusted ${moved.reflowedIds.length} overlapping flexible activit${moved.reflowedIds.length === 1 ? 'y' : 'ies'}`);
    }
    if (moved.fixedConflictTitles.length > 0) {
      summary.push(`Warning: overlaps fixed commitment "${moved.fixedConflictTitles.join(', ')}"`);
    }

    return {
      ok: true,
      description: `Move "${match.title}" to ${formatTimeDisplay(newTime)}`,
      changesSummary: summary,
      affectedIds: [match.id, ...moved.reflowedIds],
      proposedRoutine: moved.routine,
      needsConfirmation: true,
    };
  }

  // 3. "Add ..." / "Tomorrow I have ..."
  const parsed = parseNaturalRoutine(clean.replace(/^(add|tomorrow\s+i\s+have|schedule)\s+/i, ''));
  if (parsed.activities.length > 0) {
    const newAct = parsed.activities[0];
    if (lower.includes('tomorrow')) {
      newAct.days = [(dayOfWeek + 1) % 7];
    } else if (lower.includes('today')) {
      newAct.days = [dayOfWeek];
    }
    return {
      ok: true,
      description: `Add "${newAct.title}" (${formatTimeDisplay(newAct.startTime)} – ${formatTimeDisplay(newAct.endTime)})`,
      changesSummary: [
        `New ${CATEGORY_META[newAct.category].label.toLowerCase()} block: ${newAct.title}`,
        `Time: ${formatTimeDisplay(newAct.startTime)} – ${formatTimeDisplay(newAct.endTime)} (${newAct.durationMinutes}m)`,
      ],
      affectedIds: [newAct.id],
      proposedRoutine: {
        ...routine,
        activities: [...routine.activities, newAct],
        updatedAt: Date.now(),
      },
      needsConfirmation: true,
    };
  }

  return {
    ok: false,
    description: 'Command not recognized.',
    changesSummary: [],
    affectedIds: [],
    proposedRoutine: routine,
    needsConfirmation: false,
    error: 'Try: "Move evening study to 7 PM", "Add 30 minutes of walking at 6 AM", or "Make Sunday lighter".',
  };
}

// =============================================================================
// DAILY EXECUTION & RECOVERY
// =============================================================================

export interface RoutineLiveStatus {
  current: RoutineActivity | null;
  next: RoutineActivity | null;
  missed: RoutineActivity[];
  remaining: RoutineActivity[];
  completedCount: number;
  totalCount: number;
  progressPct: number;
}

export function getCurrentAndNextActivity(
  schedule: RoutineScheduleResult,
  dateStr: string,
  nowMinutes: number
): RoutineLiveStatus {
  const acts = schedule.activities;
  if (acts.length === 0) {
    return {
      current: null,
      next: null,
      missed: [],
      remaining: [],
      completedCount: 0,
      totalCount: 0,
      progressPct: 0,
    };
  }

  let current: RoutineActivity | null = null;
  let next: RoutineActivity | null = null;
  const missed: RoutineActivity[] = [];
  const remaining: RoutineActivity[] = [];
  let completedCount = 0;

  for (const act of acts) {
    const status = getActivityStatusForDate(act, dateStr);
    const s = timeToMinutes(act.startTime);
    let e = timeToMinutes(act.endTime);
    if (e <= s) e += 1440;

    if (status === 'completed') {
      completedCount += 1;
      continue;
    }
    if (status === 'skipped') continue;

    if (nowMinutes >= s && nowMinutes < e) {
      current = act;
    } else if (s > nowMinutes) {
      remaining.push(act);
      if (!next) next = act;
    } else if (e <= nowMinutes) {
      missed.push(act);
    }
  }

  const totalCount = acts.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return { current, next, missed, remaining, completedCount, totalCount, progressPct };
}

// =============================================================================
// REAL-DATA ROUTINE INSIGHTS (Zero fabricated scores)
// =============================================================================

export function getRoutineInsights(
  routine: Routine,
  schedule: RoutineScheduleResult,
  history: RoutineHistoryEntry[],
  sessions: FocusSession[]
): string[] {
  const insights: string[] = [];

  if (schedule.plannedStudyMinutes < routine.dailyStudyGoalMinutes) {
    const gap = routine.dailyStudyGoalMinutes - schedule.plannedStudyMinutes;
    insights.push(
      `Your scheduled study blocks total ${formatDurationCompact(schedule.plannedStudyMinutes)}, which is ${formatDurationCompact(gap)} below your ${formatDurationCompact(routine.dailyStudyGoalMinutes)} daily goal.`
    );
  } else if (routine.dailyStudyGoalMinutes > 0) {
    insights.push(
      `Planned study (${formatDurationCompact(schedule.plannedStudyMinutes)}) meets your ${formatDurationCompact(routine.dailyStudyGoalMinutes)} daily goal.`
    );
  }

  const bigFree = schedule.slots
    .filter((s) => s.kind === 'free' && s.durationMinutes >= 30)
    .sort((a, b) => b.durationMinutes - a.durationMinutes)[0];
  if (bigFree) {
    insights.push(
      `You have an open ${formatDurationCompact(bigFree.durationMinutes)} window from ${formatTimeDisplay(bigFree.startTime)} to ${formatTimeDisplay(bigFree.endTime)}.`
    );
  }

  // Check tight transitions (0 min between consecutive activities)
  let tightCount = 0;
  for (let i = 0; i < schedule.activities.length - 1; i++) {
    const curEnd = timeToMinutes(schedule.activities[i].endTime);
    const nextStart = timeToMinutes(schedule.activities[i + 1].startTime);
    if (nextStart >= curEnd && nextStart - curEnd < 5) tightCount += 1;
  }
  if (tightCount >= 2) {
    insights.push(
      `${tightCount} activity transitions have under 5 minutes buffer. Adding 5–10 minute breathers can reduce rushing.`
    );
  }

  // Real history insights
  const mine = history.filter((h) => h.routineId === routine.id);
  if (mine.length >= 3) {
    const skippedOrResched = mine.filter((h) => h.status === 'rescheduled' || h.status === 'skipped').length;
    if (skippedOrResched / mine.length >= 0.35) {
      insights.push(
        `${Math.round((skippedOrResched / mine.length) * 100)}% of recent routine entries were skipped or rescheduled — consider shortening peak blocks.`
      );
    }

    const morningStudy = routine.activities.filter(
      (a) => a.category === 'study' && timeToMinutes(a.startTime) < 12 * 60
    );
    if (morningStudy.length > 0) {
      const mIds = new Set(morningStudy.map((a) => a.id));
      const mHist = mine.filter((h) => mIds.has(h.activityId));
      const mDone = mHist.filter((h) => h.status === 'completed').length;
      if (mHist.length >= 2) {
        insights.push(
          `Morning study blocks are completed ${Math.round((mDone / mHist.length) * 100)}% of the time (${mDone}/${mHist.length} logged).`
        );
      }
    }
  }

  if (sessions.length > 0) {
    const totalActual = Math.round(sessions.reduce((s, x) => s + x.durationMinutes, 0));
    insights.push(`Total actual focus logged in Arthovate: ${formatDurationCompact(totalActual)} across ${sessions.length} session${sessions.length === 1 ? '' : 's'}.`);
  }

  return insights;
}

// =============================================================================
// WEEKLY COPY HELPER
// =============================================================================

export function copyDayActivities(
  routine: Routine,
  fromDay: number,
  toDays: number[]
): Routine {
  const source = routine.activities.filter((a) => a.days.includes(fromDay));
  const targetSet = new Set(toDays.filter((d) => d !== fromDay));
  if (targetSet.size === 0) return routine;

  // Remove target days from existing activities
  const cleaned = routine.activities
    .map((a) => ({
      ...a,
      days: a.days.filter((d) => !targetSet.has(d)),
    }))
    .filter((a) => a.days.length > 0);

  // Clone source activities onto target days
  const clones = source.map((a) => ({
    ...a,
    id: generateId(),
    days: Array.from(targetSet),
    statusOverrides: {},
  }));

  return {
    ...routine,
    activities: [...cleaned, ...clones],
    updatedAt: Date.now(),
  };
}
