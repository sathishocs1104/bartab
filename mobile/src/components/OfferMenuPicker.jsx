import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { AppInput, SelectSheet } from './ui';

export default function OfferMenuPicker({ catalog, scope, selected, onScopeChange, onChange }) {
  const { theme } = useTheme();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [review, setReview] = useState(false);

  const items = scope === 'ITEMS';
  const noun = items ? 'items' : 'categories';
  const options = items
    ? (catalog.menu || []).map((item) => ({
        id: item.id,
        name: item.name,
        detail: `${item.size || 'Standard'} · ${item.category}`,
        category: item.category,
      }))
    : (catalog.categories || []).map((cat) => ({
        id: cat.name,
        name: cat.name,
        detail: cat.type,
      }));

  const selectedIds = new Set(selected);
  const knownIds = new Set(options.map((option) => option.id));
  const allOptions = [
    ...options,
    ...selected
      .filter((id) => !knownIds.has(id))
      .map((id) => ({ id, name: items ? 'Unavailable menu item' : id, detail: 'No longer in the menu' })),
  ];

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter(
    (option) =>
      (!category || option.category === category) &&
      words.every((word) => `${option.name} ${option.detail}`.toLowerCase().includes(word))
  );
  const visible = review ? allOptions.filter((option) => selectedIds.has(option.id)) : matches;

  const resetFilters = () => {
    setSearch('');
    setCategory('');
  };

  const toggle = (id) =>
    onChange(selectedIds.has(id) ? selected.filter((value) => value !== id) : [...selected, id]);
  const allSelected = matches.length > 0 && matches.every((option) => selectedIds.has(option.id));

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
          Choose a category or pick individual items
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            ['CATEGORIES', 'By category', 'For example, all Beer'],
            ['ITEMS', 'Pick items', 'Choose drinks, food & sizes'],
          ].map(([value, title, description]) => {
            const active = scope === value;
            return (
              <Pressable
                key={value}
                unstable_pressDelay={0}
                onPress={() => {
                  onScopeChange(value);
                  resetFilters();
                  setReview(false);
                }}
                style={{
                  flex: 1,
                  minHeight: 72,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: active ? theme.accent : theme.line,
                  backgroundColor: active ? theme.accentBg : theme.surfaceSoft,
                  padding: 12,
                  gap: 4,
                }}
              >
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: active ? theme.accent : theme.content }}>
                  {title}
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 11.5, lineHeight: 16, color: theme.contentMuted }}>
                  {description}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: theme.contentSubtle }}>
          {items
            ? 'Each size is separate. Select the sizes you want to discount.'
            : 'The offer covers every item and size in the categories you select.'}
        </Text>
      </View>

      <View style={{ borderRadius: 16, borderWidth: 1, borderColor: theme.line, overflow: 'hidden' }}>
        <View style={{ gap: 10, borderBottomWidth: 1, borderBottomColor: theme.line, backgroundColor: theme.surfaceSoft, padding: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              unstable_pressDelay={0}
              onPress={() => setReview(false)}
              style={{
                flex: 1,
                minHeight: 42,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: !review ? theme.accentBg : 'transparent',
              }}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: !review ? theme.accent : theme.contentMuted }}>
                Browse menu
              </Text>
            </Pressable>
            <Pressable
              unstable_pressDelay={0}
              onPress={() => setReview(true)}
              style={{
                flex: 1,
                minHeight: 42,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: review ? theme.accentBg : 'transparent',
              }}
            >
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13, color: review ? theme.accent : theme.contentMuted }}>
                Selected ({selected.length})
              </Text>
            </Pressable>
          </View>

          {!review ? (
            <>
              <View style={{ position: 'relative', justifyContent: 'center' }}>
                <AppInput
                  placeholder={items ? 'Search name, size or category' : 'Search categories, e.g. Beer'}
                  value={search}
                  onChangeText={setSearch}
                  style={{ minHeight: 46, paddingRight: search ? 64 : 14 }}
                />
                {search ? (
                  <Pressable
                    unstable_pressDelay={0}
                    onPress={() => setSearch('')}
                    style={{ position: 'absolute', right: 8, paddingHorizontal: 10, paddingVertical: 8 }}
                  >
                    <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12.5, color: theme.accent }}>Clear</Text>
                  </Pressable>
                ) : null}
              </View>

              {items ? (
                <SelectSheet
                  label="Category"
                  value={category}
                  options={[
                    { value: '', label: 'All categories' },
                    ...[...new Set((catalog.menu || []).map((item) => item.category))].sort().map((name) => ({
                      value: name,
                      label: name,
                    })),
                  ]}
                  onChange={setCategory}
                />
              ) : null}
            </>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
              {review ? `${selected.length} ${noun} selected` : `${matches.length} ${noun} found`}
            </Text>
            {!review && matches.length > 0 ? (
              <Pressable
                unstable_pressDelay={0}
                disabled={allSelected}
                onPress={() => onChange([...new Set([...selected, ...matches.map((option) => option.id)])])}
                style={{ opacity: allSelected ? 0.5 : 1, paddingVertical: 4 }}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.accent }}>
                  {allSelected ? 'All shown selected' : `Select all shown (${matches.length})`}
                </Text>
              </Pressable>
            ) : null}
            {review ? (
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>Tap to remove</Text>
            ) : null}
          </View>
        </View>

        <ScrollView nestedScrollEnabled style={{ maxHeight: 280 }} contentContainerStyle={{ padding: 8, gap: 6 }}>
          {visible.map((option) => {
            const on = selectedIds.has(option.id);
            return (
              <Pressable
                key={option.id}
                unstable_pressDelay={0}
                onPress={() => toggle(option.id)}
                style={{
                  minHeight: 56,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: on ? theme.accentBorder : 'transparent',
                  backgroundColor: on ? theme.accentBg : theme.surfaceSoft,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <Ionicons
                  name={on ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={on ? theme.accentSolid : theme.contentSubtle}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>{option.name}</Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentMuted }}>{option.detail}</Text>
                </View>
              </Pressable>
            );
          })}

          {!visible.length ? (
            <View style={{ padding: 20, alignItems: 'center', gap: 6 }}>
              <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>
                {review ? 'Nothing selected yet' : 'No matches found'}
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted, textAlign: 'center' }}>
                {review ? 'Browse the menu and tap a row to add it.' : 'Try a different name or clear your filters.'}
              </Text>
              <Pressable
                unstable_pressDelay={0}
                onPress={() => {
                  resetFilters();
                  setReview(false);
                }}
                style={{ paddingHorizontal: 12, paddingVertical: 8 }}
              >
                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.accent }}>
                  {review ? 'Browse menu' : 'Clear filters'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>

        <View style={{ borderTopWidth: 1, borderTopColor: theme.line, backgroundColor: theme.accentBg, padding: 12 }}>
          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.accent }}>
            {selected.length
              ? `✓ ${selected.length} ${noun} selected for this offer`
              : `Select at least one ${items ? 'item size' : 'category'} to continue`}
          </Text>
        </View>
      </View>
    </View>
  );
}
