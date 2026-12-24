// The listings as on puppyplace.ng/pets.html: search, type pills, filters, sort,
// grid or list view, and the cards. Home has them under the page's hero, the
// Pets tab on their own.
import { router, useScrollToTop } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef, type ReactElement, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { FilterSheet } from '@/components/filter-sheet';
import { HeaderIcon } from '@/components/header-icon';
import { SiteCard } from '@/components/site-card';
import { ChevIco, FunnelIco, GridIco, HeartIco, ListIco, OthersIco, SearchIco } from '@/components/site-icons';
import { SitePicker } from '@/components/site-select';
import type { Pet } from '@/lib/api';
import { usePets } from '@/lib/pets';
import { toggleSaved, useSaved } from '@/lib/saved';
import { C, F, matches, NO_FILTERS, PILLS, shadow, SORT_OPTIONS, sortPets, type Filters } from '@/lib/site';

type State = ReturnType<typeof usePetList>;

// What a list is showing, and how the screen around it changes that.
export function usePetList() {
  const { pets, error, refreshing, refresh } = usePets();
  const saved = useSaved();
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [input, setInput] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const list = useRef<FlatList<Pet[]>>(null);
  const search = useRef<ComponentRef<typeof TextInput>>(null);
  const toolbarY = useRef(0);
  useScrollToTop(list);

  const all = useMemo(() => pets || [], [pets]);
  const shown = useMemo(
    () => (savedOnly ? all.filter((p) => saved.includes(p.id)) : sortPets(all.filter((p) => matches(p, f)), f.sort)),
    [all, f, saved, savedOnly],
  );

  const toTop = () => list.current?.scrollToOffset({ offset: 0, animated: true });
  const toToolbar = () => list.current?.scrollToOffset({ offset: Math.max(0, toolbarY.current), animated: true });
  return {
    pets, error, refreshing, refresh, all, shown, saved, f, setF, input, setInput, savedOnly, setSavedOnly, list, search, toolbarY, toTop, toToolbar,
    savedCount: saved.filter((id) => all.some((p) => p.id === id)).length,
    showType: (type: string) => {
      setSavedOnly(false);
      setF((x) => ({ ...x, types: type === 'all' ? [] : [type] }));
    },
    applySearch: () => {
      setSavedOnly(false);
      setF((x) => ({ ...x, q: input.trim() }));
      if (input.trim()) toToolbar();
    },
  };
}

// `plain`: on a white bar, where the hero's white box would not show.
export function PetSearch({ at, plain }: { at: State; plain?: boolean }) {
  return (
    <View style={[s.searchBox, plain && { backgroundColor: C.light, borderColor: C.border, borderWidth: 1, paddingRight: 3, shadowOpacity: 0 }]}>
      <SearchIco size={20} sw={2.2} color={C.text} />
      <TextInput
        ref={at.search}
        value={at.input}
        onChangeText={(v) => {
          at.setInput(v);
          if (!v) at.setF((x) => ({ ...x, q: '' }));
        }}
        onSubmitEditing={at.applySearch}
        placeholder="Search by breed, location or pet type..."
        placeholderTextColor="#8a8d94"
        returnKeyType="search"
        autoCorrect={false}
        accessibilityLabel="Search pets"
        style={s.searchInput}
      />
      <Pressable onPress={at.applySearch} accessibilityRole="button" style={({ pressed }) => [s.searchBtn, pressed && { backgroundColor: C.orangeD }]}>
        <Text style={s.searchBtnText}>Search</Text>
      </Pressable>
    </View>
  );
}

// The heart at the top right: only the saved pets, or all of them again.
export function SavedIcon({ at, color }: { at: State; color: string }) {
  return (
    <HeaderIcon
      label={at.savedCount ? `Saved pets, ${at.savedCount}` : 'Saved pets'}
      count={at.savedCount}
      onPress={() => {
        at.setSavedOnly((v) => !v);
        setTimeout(at.toToolbar, 50);
      }}>
      <HeartIco color={at.savedOnly ? C.orange : color} />
    </HeaderIcon>
  );
}

export function PetList({ at, top, bottom }: { at: State; top?: ReactNode; bottom: ReactElement }) {
  const { width } = useWindowDimensions();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { all, shown, f, setF } = at;
  const grid = view === 'grid';

  // Rows made here, not with numColumns: changing that would start the list
  // again from the top.
  const rows = useMemo(() => (grid ? shown.flatMap((_, i) => (i % 2 ? [] : [shown.slice(i, i + 2)])) : shown.map((p) => [p])), [grid, shown]);
  const locations = useMemo(() => {
    const seen = new Map<string, string>();
    all.forEach((p) => {
      const l = String(p.location || '').trim();
      if (l && !seen.has(l.toLowerCase())) seen.set(l.toLowerCase(), l);
    });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [all]);
  const pillOn = f.types.length === 1 ? f.types[0] : f.types.length ? null : 'all';

  const header = (
    <View>
      {top}
      <View style={s.toolbar} onLayout={(e) => (at.toolbarY.current = e.nativeEvent.layout.y)}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pills} style={{ overflow: 'visible', marginVertical: -4 }}>
          {PILLS.map((p) => {
            const on = pillOn === p.type;
            return (
              <Pressable key={p.type} onPress={() => at.showType(p.type)} accessibilityRole="button" accessibilityLabel={p.label} accessibilityState={{ selected: on }} style={[s.pill, on && s.pillOn]}>
                {p.emoji ? <Text style={s.em}>{p.emoji}</Text> : <OthersIco color={on ? C.white : C.text} />}
                <Text style={[s.pillText, on && s.pillTextOn]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={s.tools}>
          <Pressable onPress={() => setFiltersOpen(true)} accessibilityRole="button" style={s.filterOpen}>
            <FunnelIco color={C.orange} />
            <Text style={s.filterText}>Filters</Text>
          </Pressable>
          <View style={s.toolsR}>
            <SitePicker title="Sort by" options={SORT_OPTIONS} value={f.sort} onChange={(v) => setF((x) => ({ ...x, sort: v as Filters['sort'] }))}>
              {(label, open) => (
                <Pressable onPress={open} style={s.sort} accessibilityRole="button" accessibilityLabel="Sort pets">
                  <Text numberOfLines={1} style={s.sortText}>
                    {label}
                  </Text>
                  <ChevIco color={C.text} />
                </Pressable>
              )}
            </SitePicker>
            <View style={s.viewToggle}>
              {(['grid', 'list'] as const).map((v) => (
                <Pressable key={v} onPress={() => setView(v)} accessibilityRole="button" accessibilityLabel={v === 'grid' ? 'Grid view' : 'List view'} accessibilityState={{ selected: view === v }} style={[s.viewBtn, view === v && { backgroundColor: C.orange }]}>
                  {v === 'grid' ? <GridIco color={view === v ? C.white : '#4a4d55'} /> : <ListIco color={view === v ? C.white : '#4a4d55'} />}
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </View>
    </View>
  );

  const empty = (
    <View style={s.emptyWrap}>
      <View style={s.empty}>
        <Text style={s.emptyIco}>🐾</Text>
        {!at.pets && !at.error ? (
          <Text style={s.emptyText}>Loading pets…</Text>
        ) : at.error && !at.pets ? (
          <Text style={s.emptyText}>We couldn’t load the pets just now. Pull down to try again.</Text>
        ) : at.savedOnly ? (
          <Text style={s.emptyText}>You haven’t saved any pets yet. Tap the ♡ on a pet to save it.</Text>
        ) : (
          <>
            <Text style={s.emptyText}>{all.length ? 'No pets match your filters.' : 'No pets listed in Nigeria yet. Check back soon!'}</Text>
            {all.length ? (
              <Pressable onPress={() => router.navigate('/sell')} accessibilityRole="button" style={s.sellPill}>
                <Text style={s.sellPillText}>🐶 Selling a dog? List it free →</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </View>
    </View>
  );

  return (
    <>
      <FlatList
        ref={at.list}
        data={rows}
        keyExtractor={(row) => String(row[0].id)}
        renderItem={({ item: row }) => (
          <View style={s.row}>
            {row.map((p) => (
              <View key={p.id} style={{ flex: 1, maxWidth: grid ? (width - 32 - 12) / 2 : undefined }}>
                <SiteCard pet={p} saved={at.saved.includes(p.id)} onHeart={toggleSaved} list={!grid} />
              </View>
            ))}
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={bottom}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={at.refreshing} onRefresh={at.refresh} tintColor={C.orange} colors={[C.orange]} />}
        initialNumToRender={6}
      />
      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        value={f}
        locations={locations}
        onReset={() => {
          setF({ ...NO_FILTERS, sort: f.sort });
          at.setInput('');
          at.setSavedOnly(false);
        }}
        onApply={(d) => {
          at.setSavedOnly(false);
          setF((x) => ({ ...x, ...d }));
          setFiltersOpen(false);
        }}
      />
    </>
  );
}

const s = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.white,
    borderRadius: 50,
    height: 48,
    paddingLeft: 16,
    paddingRight: 4,
    borderWidth: 2,
    borderColor: C.white,
    shadowColor: '#fff',
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 0 },
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, color: C.text, paddingHorizontal: 12, fontFamily: F[400], paddingVertical: 0 },
  searchBtn: { backgroundColor: C.orange, borderRadius: 50, height: 40, paddingHorizontal: 20, justifyContent: 'center' },
  searchBtnText: { color: C.white, fontSize: 14, fontFamily: F[600] },

  toolbar: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14, gap: 16 },
  pills: { gap: 10, paddingVertical: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 34, paddingHorizontal: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 50, ...shadow },
  pillOn: { backgroundColor: C.orange, borderColor: C.orange, paddingHorizontal: 18 },
  em: { fontSize: 17, lineHeight: 20 },
  pillText: { fontSize: 13, fontFamily: F[500], color: C.text },
  pillTextOn: { color: C.white, fontFamily: F[700] },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  filterOpen: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingHorizontal: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 10, ...shadow },
  filterText: { fontSize: 12, fontFamily: F[600], color: C.text },
  toolsR: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 0 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 36, paddingLeft: 14, paddingRight: 10, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 10, flexShrink: 1, ...shadow },
  sortText: { fontSize: 12, fontFamily: F[500], color: C.text, maxWidth: 130, minWidth: 96, flexShrink: 1 },
  viewToggle: { flexDirection: 'row', backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 50, padding: 3, ...shadow },
  viewBtn: { width: 36, height: 30, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },

  row: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },

  emptyWrap: { paddingHorizontal: 16 },
  empty: { alignItems: 'center', paddingVertical: 80, paddingHorizontal: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 14 },
  emptyIco: { fontSize: 52, marginBottom: 14 },
  emptyText: { color: C.gray, fontSize: 15, textAlign: 'center', fontFamily: F[400] },
  sellPill: { marginTop: 16, backgroundColor: 'rgba(237,100,54,0.1)', borderWidth: 1, borderColor: 'rgba(237,100,54,0.4)', borderRadius: 50, paddingVertical: 8, paddingHorizontal: 16 },
  sellPillText: { color: C.orange, fontFamily: F[700], fontSize: 13 },
});
