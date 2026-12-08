import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { SelectSheet } from './ui';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (value) => String(value).padStart(2, '0');

export const indiaToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

export const addDays = (date, days) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const prettyDate = (date) =>
  date
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'Choose a date';

export const prettyTime = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${pad(minute)} ${hour >= 12 ? 'PM' : 'AM'}`;
};

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function DateField({ label, value, min, onChange }) {
  const { theme } = useTheme();
  const base = value || indiaToday();
  const [yr, mo, dy] = base.split('-').map(Number);
  const currentYear = Number(indiaToday().slice(0, 4));
  const years = Array.from({ length: 4 }, (_, i) => currentYear + i);
  const maxDay = daysInMonth(yr, mo);

  const commit = (nextY, nextM, nextD) => {
    const cappedD = Math.min(nextD, daysInMonth(nextY, nextM));
    const candidate = `${nextY}-${pad(nextM)}-${pad(cappedD)}`;
    onChange(min && candidate < min ? min : candidate);
  };

  return (
    <View style={{ gap: 6, borderRadius: 14, borderWidth: 1, borderColor: theme.line, padding: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>{label}</Text>
        <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 12.5, color: theme.accent }}>{prettyDate(value)}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <SelectSheet
            label="Day"
            value={dy}
            options={Array.from({ length: maxDay }, (_, i) => ({ value: i + 1, label: pad(i + 1) }))}
            onChange={(d) => commit(yr, mo, Number(d))}
          />
        </View>
        <View style={{ flex: 1.2 }}>
          <SelectSheet
            label="Month"
            value={mo}
            options={MONTHS.map((name, i) => ({ value: i + 1, label: name }))}
            onChange={(m) => commit(yr, Number(m), dy)}
          />
        </View>
        <View style={{ flex: 1.1 }}>
          <SelectSheet
            label="Year"
            value={yr}
            options={years.map((y) => ({ value: y, label: String(y) }))}
            onChange={(y) => commit(Number(y), mo, dy)}
          />
        </View>
      </View>
    </View>
  );
}

function TimeField({ label, value, onChange }) {
  const { theme } = useTheme();
  const [hour, minute] = value.split(':').map(Number);
  const period = hour >= 12 ? 'PM' : 'AM';
  const update = (h, m, p) => onChange(`${pad((Number(h) % 12) + (p === 'PM' ? 12 : 0))}:${pad(m)}`);

  return (
    <View style={{ borderRadius: 14, borderWidth: 1, borderColor: theme.line, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>{label}</Text>
        <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.accent }}>{prettyTime(value)}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle, marginBottom: 4 }}>Hour</Text>
          <SelectSheet
            label={`${label} hour`}
            value={hour % 12 || 12}
            options={Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: pad(i + 1) }))}
            onChange={(h) => update(h, minute, period)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle, marginBottom: 4 }}>Minute</Text>
          <SelectSheet
            label={`${label} minute`}
            value={minute}
            options={Array.from({ length: 60 }, (_, i) => ({ value: i, label: pad(i) }))}
            onChange={(m) => update(hour, m, period)}
          />
        </View>
        <View style={{ flex: 1.1 }}>
          <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, color: theme.contentSubtle, marginBottom: 4 }}>AM / PM</Text>
          <SelectSheet
            label={`${label} AM or PM`}
            value={period}
            options={['AM', 'PM'].map((p) => ({ value: p, label: p }))}
            onChange={(p) => update(hour, minute, p)}
          />
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[0, 15, 30, 45].map((m) => {
          const active = minute === m;
          return (
            <Pressable
              key={m}
              unstable_pressDelay={0}
              onPress={() => update(hour, m, period)}
              style={{
                flex: 1,
                minHeight: 40,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
              }}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: active ? theme.accent : theme.content }}>
                :{pad(m)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function OfferSchedule({ form, setForm, range, setRange }) {
  const { theme } = useTheme();
  const [customTime, setCustomTime] = useState(
    !['16:00/19:00', '18:00/21:00', '21:00/00:00'].includes(`${form.startTime}/${form.endTime}`)
  );
  const change = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const today = indiaToday();
  const chooseDate = (startDate) =>
    setForm((prev) => ({
      ...prev,
      startDate,
      endDate: startDate && prev.endDate < startDate ? startDate : prev.endDate,
    }));
  const shortcut = (startDate, days) => {
    setRange(days > 1);
    change({ startDate, endDate: addDays(startDate, days - 1), weekdays: [0, 1, 2, 3, 4, 5, 6] });
  };

  const chipStyle = (active) => ({
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
    borderColor: active ? theme.accentBorder : theme.line,
  });

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 8 }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
          When should this offer run?
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            [false, 'One day'],
            [true, 'Date range'],
          ].map(([value, label]) => (
            <Pressable
              key={label}
              unstable_pressDelay={0}
              onPress={() => setRange(value)}
              style={[chipStyle(range === value), { flex: 1 }]}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: range === value ? theme.accent : theme.content }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            ['Today', today, 1],
            ['Tomorrow', addDays(today, 1), 1],
            ['Next 7 days', today, 7],
          ].map(([label, date, days]) => {
            const active =
              form.startDate === date && (days === 1 ? !range : range && form.endDate === addDays(date, days - 1));
            return (
              <Pressable key={label} unstable_pressDelay={0} onPress={() => shortcut(date, days)} style={chipStyle(active)}>
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: active ? theme.accent : theme.content }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <DateField label={range ? 'Start date' : 'Offer date'} value={form.startDate} onChange={chooseDate} />
      {range ? (
        <DateField
          label="End date (included)"
          value={form.endDate}
          min={form.startDate}
          onChange={(endDate) => change({ endDate })}
        />
      ) : null}

      {range ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>Repeat on</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[
              ['Every day', [0, 1, 2, 3, 4, 5, 6]],
              ['Weekdays', [1, 2, 3, 4, 5]],
              ['Weekend', [0, 6]],
            ].map(([label, days]) => {
              const active = days.length === form.weekdays.length && days.every((day) => form.weekdays.includes(day));
              return (
                <Pressable key={label} unstable_pressDelay={0} onPress={() => change({ weekdays: days })} style={chipStyle(active)}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: active ? theme.accent : theme.content }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DAYS.map((label, day) => {
              const active = form.weekdays.includes(day);
              return (
                <Pressable
                  key={day}
                  unstable_pressDelay={0}
                  onPress={() =>
                    change({
                      weekdays: active ? form.weekdays.filter((d) => d !== day) : [...form.weekdays, day],
                    })
                  }
                  style={[chipStyle(active), { width: '23%' }]}
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: active ? theme.accent : theme.content }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>Offer hours</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            [true, 'All day'],
            [false, 'Set hours'],
          ].map(([value, label]) => (
            <Pressable
              key={label}
              unstable_pressDelay={0}
              onPress={() => change({ allDay: value })}
              style={[chipStyle(form.allDay === value), { flex: 1 }]}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: form.allDay === value ? theme.accent : theme.content }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {!form.allDay ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[
              ['4–7 PM', '16:00', '19:00'],
              ['6–9 PM', '18:00', '21:00'],
              ['9 PM–12 AM', '21:00', '00:00'],
            ].map(([label, startTime, endTime]) => {
              const active = form.startTime === startTime && form.endTime === endTime;
              return (
                <Pressable
                  key={label}
                  unstable_pressDelay={0}
                  onPress={() => {
                    change({ startTime, endTime });
                    setCustomTime(false);
                  }}
                  style={chipStyle(active)}
                >
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: active ? theme.accent : theme.content }}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            unstable_pressDelay={0}
            onPress={() => setCustomTime(!customTime)}
            style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
          >
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.accent }}>
              {customTime ? 'Hide custom hours' : 'Choose different hours'}
            </Text>
          </Pressable>

          {customTime ? (
            <View style={{ gap: 10 }}>
              <TimeField label="Start time" value={form.startTime} onChange={(startTime) => change({ startTime })} />
              <TimeField label="End time" value={form.endTime} onChange={(endTime) => change({ endTime })} />
            </View>
          ) : null}

          {form.startTime === form.endTime ? (
            <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.rose }}>
              Choose a different end time, or select All day.
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={{ borderRadius: 14, backgroundColor: theme.accentBg, padding: 12, gap: 4 }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
          {prettyDate(form.startDate)}
          {range ? ` → ${prettyDate(form.endDate)}` : ''}
        </Text>
        {range ? (
          <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content }}>
            {form.weekdays.length === 7
              ? 'Every day'
              : DAYS.filter((_, day) => form.weekdays.includes(day)).join(', ') || 'Choose at least one day'}
          </Text>
        ) : null}
        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.content }}>
          {form.allDay
            ? 'All day'
            : `${prettyTime(form.startTime)} – ${prettyTime(form.endTime)}${form.endTime < form.startTime ? ' (next day)' : ''}`}{' '}
          · IST
        </Text>
        {!form.allDay && form.endTime < form.startTime ? (
          <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted, marginTop: 2 }}>
            Ends the following morning. Selected dates are the nights the offer starts.
          </Text>
        ) : null}
      </View>
    </View>
  );
}
