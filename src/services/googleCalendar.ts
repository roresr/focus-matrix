import { GoogleCalendarEvent, QUADRANT_META, TodoItem } from '../types';
import { addDays, parseDateKey, toDateKey } from '../utils/date';
import { DriveAuthExpiredError } from './googleDrive';

const CALENDAR_EVENTS_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

interface RawGoogleEvent {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  start?: {
    date?: string;
    dateTime?: string;
  };
  end?: {
    date?: string;
    dateTime?: string;
  };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatTimezoneOffset(date: Date): string {
  const offsetMin = -date.getTimezoneOffset(); // minutes east of UTC (e.g. +540 for KST)
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  return `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

/**
 * Formats a local YYYY-MM-DD and HH:mm into RFC3339 with the browser's actual local timezone offset.
 */
export function toLocalRfc3339(dateKey: string, time: string): string {
  const [h, m] = time.split(':').map(Number);
  const base = parseDateKey(dateKey);
  base.setHours(h || 0, m || 0, 0, 0);
  const offset = formatTimezoneOffset(base);
  return `${toDateKey(base)}T${pad2(base.getHours())}:${pad2(base.getMinutes())}:00${offset}`;
}

function addOneHour(dateKey: string, time: string): { dateKey: string; time: string } {
  const [h, m] = time.split(':').map(Number);
  const d = parseDateKey(dateKey);
  d.setHours((h || 0) + 1, m || 0, 0, 0);
  return {
    dateKey: toDateKey(d),
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
  };
}

function parseCalendarError(status: number): Error {
  if (status === 401) {
    return new DriveAuthExpiredError();
  }
  if (status === 403) {
    return new Error(
      "Google Cloud Console에서 'Google Calendar API'를 사용 설정한 뒤 Google을 다시 연결해 주세요.",
    );
  }
  return new Error(`Google 캘린더 요청 실패 (HTTP ${status})`);
}

function buildTodoEventBody(todo: TodoItem): Record<string, unknown> {
  const dueDate = todo.dueDate as string;
  const meta = QUADRANT_META[todo.quadrant];
  const summary = `${todo.completed ? '✅ ' : ''}[${meta.code}] ${todo.title}`;
  const description = todo.memo?.trim() || '포커스 매트릭스에서 연동된 할일';

  if (todo.dueTime) {
    const end = addOneHour(dueDate, todo.dueTime);
    return {
      summary,
      description,
      start: { dateTime: toLocalRfc3339(dueDate, todo.dueTime) },
      end: { dateTime: toLocalRfc3339(end.dateKey, end.time) },
    };
  }

  return {
    summary,
    description,
    start: { date: dueDate },
    end: { date: addDays(dueDate, 1) },
  };
}

export async function fetchGoogleCalendarEvents(
  accessToken: string,
  startDateKey: string,
  endDateKey: string,
): Promise<GoogleCalendarEvent[]> {
  const timeMin = toLocalRfc3339(startDateKey, '00:00');
  const timeMax = toLocalRfc3339(addDays(endDateKey, 1), '00:00');

  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
    timeMin,
    timeMax,
  });

  const res = await fetch(`${CALENDAR_EVENTS_BASE}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw parseCalendarError(res.status);
  }

  const json = (await res.json()) as { items?: RawGoogleEvent[] };
  const items = json.items ?? [];
  const parsed: GoogleCalendarEvent[] = [];

  for (const raw of items) {
    if (!raw.id || raw.status === 'cancelled') continue;

    if (raw.start?.date) {
      parsed.push({
        id: raw.id,
        title: raw.summary?.trim() || '(제목 없음)',
        dateKey: raw.start.date,
        allDay: true,
        htmlLink: raw.htmlLink,
        description: raw.description,
        rawStart: raw.start.date,
        rawEnd: raw.end?.date,
      });
    } else if (raw.start?.dateTime) {
      const startDt = new Date(raw.start.dateTime);
      parsed.push({
        id: raw.id,
        title: raw.summary?.trim() || '(제목 없음)',
        dateKey: toDateKey(startDt),
        time: `${pad2(startDt.getHours())}:${pad2(startDt.getMinutes())}`,
        allDay: false,
        htmlLink: raw.htmlLink,
        description: raw.description,
        rawStart: raw.start.dateTime,
        rawEnd: raw.end?.dateTime,
      });
    }
  }

  return parsed;
}

export async function upsertTodoToGoogleCalendar(
  accessToken: string,
  todo: TodoItem,
): Promise<string> {
  if (!todo.dueDate) {
    throw new Error('날짜가 없는 할일은 Google 캘린더에 등록할 수 없습니다.');
  }

  const body = JSON.stringify(buildTodoEventBody(todo));

  if (todo.googleEventId) {
    const patchRes = await fetch(
      `${CALENDAR_EVENTS_BASE}/${encodeURIComponent(todo.googleEventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body,
      },
    );

    if (patchRes.ok) {
      const json = (await patchRes.json()) as { id: string };
      return json.id;
    }
    if (patchRes.status !== 404 && patchRes.status !== 410) {
      throw parseCalendarError(patchRes.status);
    }
  }

  const createRes = await fetch(CALENDAR_EVENTS_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body,
  });

  if (!createRes.ok) {
    throw parseCalendarError(createRes.status);
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  eventId: string,
): Promise<void> {
  const res = await fetch(`${CALENDAR_EVENTS_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 404 || res.status === 410) return;
  if (!res.ok) {
    throw parseCalendarError(res.status);
  }
}

export async function moveGoogleCalendarEvent(
  accessToken: string,
  event: GoogleCalendarEvent,
  targetDateKey: string,
): Promise<void> {
  let payload: Record<string, unknown>;

  if (event.allDay || !event.time) {
    payload = {
      start: { date: targetDateKey },
      end: { date: addDays(targetDateKey, 1) },
    };
  } else {
    let durationMs = 60 * 60 * 1000;
    if (event.rawStart && event.rawEnd) {
      const diff = new Date(event.rawEnd).getTime() - new Date(event.rawStart).getTime();
      if (diff > 0) durationMs = diff;
    }
    const [h, m] = event.time.split(':').map(Number);
    const startDt = parseDateKey(targetDateKey);
    startDt.setHours(h || 0, m || 0, 0, 0);
    const endDt = new Date(startDt.getTime() + durationMs);
    const endDateKey = toDateKey(endDt);
    const endTime = `${pad2(endDt.getHours())}:${pad2(endDt.getMinutes())}`;

    payload = {
      start: { dateTime: toLocalRfc3339(targetDateKey, event.time) },
      end: { dateTime: toLocalRfc3339(endDateKey, endTime) },
    };
  }

  const res = await fetch(`${CALENDAR_EVENTS_BASE}/${encodeURIComponent(event.id)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw parseCalendarError(res.status);
  }
}
