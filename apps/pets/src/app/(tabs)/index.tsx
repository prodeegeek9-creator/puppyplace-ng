// The home screen: puppyplace.ng/pets.html as it looks on a phone (the page's
// max-width:760px rules in templates/pets.html), drawn natively. Same nav, hero,
// listings (components/pet-list.tsx), buying and selling text, questions and
// footer. The words below the listings come from the site (/api/pets-page).
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';

import { HeaderIcon, MessagesIcon } from '@/components/header-icon';
import { PetList, PetSearch, SavedIcon, usePetList } from '@/components/pet-list';
import { ChatIco, HeadsetIco, HeartIco, SearchIco, ShieldOkIco, SOCIALS } from '@/components/site-icons';
import { api, SITE } from '@/lib/api';
import { C, DEFAULT_HERO, F, shadow, type PageText } from '@/lib/site';

const openSite = (path: string) => WebBrowser.openBrowserAsync(path.startsWith('http') ? path : `${SITE}${path}`);
const KIND_PATHS: Record<string, string> = {
  '/dogs-for-sale.html': 'Dog',
  '/cats-for-sale.html': 'Cat',
  '/birds-for-sale.html': 'Bird',
  '/rabbits-for-sale.html': 'Rabbit',
  '/fish-for-sale.html': 'Fish',
  '/other-pets-for-sale.html': 'other',
};

export default function Home() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const at = usePetList();
  const [text, setText] = useState<PageText | null>(null);
  const [faqOpen, setFaqOpen] = useState<Set<number>>(new Set());

  useEffect(() => {
    api<PageText>('/api/pets-page').then(setText, () => {});
  }, []);

  // Phone sizes from the page's media queries
  const small = width <= 380;
  const navPad = width <= 420 ? 12 : 16;
  const navGap = width <= 420 ? 8 : width <= 480 ? 10 : 14;

  const nav = (
    <View style={[s.nav, { paddingTop: insets.top, height: 60 + insets.top, paddingHorizontal: navPad }]}>
      <Pressable onPress={at.toTop} accessibilityRole="button" accessibilityLabel="PuppyPlace, back to the top" style={s.logo}>
        <Image source={require('@/assets/images/logo.png')} style={s.logoImg} contentFit="contain" contentPosition="left" />
      </Pressable>
      <View style={[s.navRight, { gap: navGap }]}>
        <HeaderIcon
          label="Search pets"
          onPress={() => {
            at.toTop();
            at.search.current?.focus();
          }}>
          <SearchIco />
        </HeaderIcon>
        <SavedIcon at={at} color={C.white} />
        <MessagesIcon color={C.white} />
      </View>
    </View>
  );

  const hero = text || DEFAULT_HERO;
  const trust = [
    { icon: <HeartIco size={26} sw={1.8} color={C.trustGreen} />, label: 'Free\nListings' },
    { icon: <ChatIco size={26} sw={1.8} color={C.trustGreen} />, label: 'Chat on\nWhatsApp' },
    { icon: <ShieldOkIco size={26} sw={1.8} color={C.trustGreen} />, label: 'Safety\nTips' },
    { icon: <HeadsetIco color={C.orange} />, label: 'Real\nSupport' },
  ];

  const top = (
    <View style={s.hero}>
      <View style={s.heroImg} pointerEvents="none">
        {/* Half see-through itself, not the box: Android would fade the gradient too, and its edge would show. */}
        <Image source={require('@/assets/images/pets-hero-puppy.jpg')} style={[StyleSheet.absoluteFill, { opacity: 0.5 }]} contentFit="cover" contentPosition={{ left: '38%', top: '50%' }} />
        <LinearGradient
          colors={['#151513', 'rgba(21,21,19,0.4)', 'rgba(21,21,19,0)']}
          locations={[0, 0.45, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={s.heroInner}>
        <Text style={s.eyebrow}>Healthy pets. Happy homes.</Text>
        <Text style={[s.h1, small && { fontSize: 29, lineHeight: 31.3 }]}>
          {hero.h1.map((l, i) => (
            <Text key={i}>
              {i ? '\n' : ''}
              {l.text}
              {l.accent ? <Text style={{ color: C.orange }}>{l.accent}</Text> : null}
              {l.after}
            </Text>
          ))}
        </Text>
        <Text style={s.sub}>{hero.sub}</Text>
        <PetSearch at={at} />
        <View style={s.trust}>
          {trust.map((t, i) => (
            <View key={t.label} style={[s.trustItem, i === 0 ? { borderLeftWidth: 0, paddingLeft: 0 } : null]}>
              {t.icon}
              <Text style={s.trustText}>{t.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );

  const footer = (
    <View>
      {text ? (
        <View style={s.seo}>
          <View style={s.seoCard}>
            <Text style={s.h2}>{text.buy_title}</Text>
            <Text style={s.p}>{text.buy_intro}</Text>
            <Text style={[s.p, { marginTop: 10 }]}>{text.checked}</Text>
            <Text style={[s.h2, { marginTop: 22 }]}>{text.sell_title}</Text>
            <Text style={s.p}>{text.sell_text}</Text>
            <View style={s.ctas}>
              <Pressable onPress={() => router.navigate('/sell')} style={({ pressed }) => [s.seoBtn, pressed && { backgroundColor: C.orangeD }]}>
                <Text style={s.seoBtnText}>{text.sell_cta.label}</Text>
              </Pressable>
              {text.adoption_cta ? (
                <Pressable onPress={() => openSite(text.adoption_cta!.href)} style={[s.seoBtn, s.ghost]}>
                  <Text style={[s.seoBtnText, { color: C.orange }]}>{text.adoption_cta.label}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={s.seoCard}>
            {text.browse.map((b, i) => (
              <View key={b.title}>
                <Text style={[s.h2, i ? { marginTop: 22 } : null]}>{b.title}</Text>
                <View style={s.links}>
                  {b.links.map((l) => (
                    <Pressable
                      key={l.href}
                      onPress={() => {
                        const kind = KIND_PATHS[l.href];
                        if (!kind) return openSite(l.href);
                        at.showType(kind);
                        at.toToolbar();
                      }}
                      style={s.link}>
                      <Text style={s.linkText}>
                        {l.label}
                        {l.n != null ? <Text style={s.linkN}> {l.n}</Text> : null}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </View>

          <View style={s.seoCard}>
            <Text style={s.h2}>{text.faq_title}</Text>
            {text.faqs.map((q, i) => {
              const open = faqOpen.has(i);
              return (
                <View key={q.q} style={[s.faq, i === 0 && { borderTopWidth: 0 }]}>
                  <Pressable
                    onPress={() =>
                      setFaqOpen((cur) => {
                        const n = new Set(cur);
                        if (n.has(i)) n.delete(i);
                        else n.add(i);
                        return n;
                      })
                    }
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    style={s.summary}>
                    <Text style={s.summaryText}>{q.q}</Text>
                    <Text style={s.plus}>{open ? '–' : '+'}</Text>
                  </Pressable>
                  {open ? <Text style={[s.p, { marginTop: 8 }]}>{q.a}</Text> : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={{ height: 40 }} />
      )}

      <View style={[s.footer, { paddingBottom: 28 }]}>
        <Text style={s.footerText}>
          <Text style={s.footerLink} onPress={() => openSite('/')}>
            PuppyPlace.ng
          </Text>
          {' · Nigeria’s Pet Marketplace\nPets here are listed by independent sellers. PuppyPlace doesn’t own or sell them, and any deal is between buyer and seller ('}
          <Text style={s.footerLink} onPress={() => openSite('/terms.html#s9')}>
            Terms
          </Text>
          {').\n'}
          {[
            ['Sell your dog', '/sell-my-dog.html'],
            ['List your pet', 'sell'],
            ['About', '/about.html'],
            ['Contact', '/contact.html'],
            ['FAQs', '/faq.html'],
            ['Terms', '/terms.html'],
            ['Privacy', '/privacy.html'],
          ].map(([label, path], i) => (
            <Text key={label}>
              {i ? ' · ' : ''}
              <Text style={s.footerLink} onPress={() => (path === 'sell' ? router.navigate('/sell') : openSite(path))}>
                {label}
              </Text>
            </Text>
          ))}
        </Text>
        <View style={s.socials}>
          {SOCIALS.map((x) => (
            <Pressable
              key={x.name}
              onPress={() => openSite(x.url)}
              disabled={x.off}
              accessibilityRole="link"
              accessibilityLabel={x.off ? `${x.name} (coming back soon)` : x.name}
              style={[s.social, x.off && { opacity: 0.3 }]}>
              <Svg width={16} height={16} viewBox="0 0 24 24">
                {x.icon}
              </Svg>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );

  return (
    <View style={s.page}>
      {/* The dark nav needs light text for the clock, while this tab is the one on screen. */}
      {focused ? <StatusBar style="light" /> : null}
      {nav}
      <PetList at={at} top={top} bottom={footer} />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.light },

  nav: { backgroundColor: C.dark, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)', zIndex: 10 },
  logo: { flexShrink: 1 },
  logoImg: { width: 175, height: 28, maxWidth: '100%' },
  navRight: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },

  hero: { backgroundColor: C.hero, overflow: 'hidden', minHeight: 311 },
  heroImg: { position: 'absolute', top: 0, right: 0, bottom: 0, width: '62%' },
  heroInner: { paddingTop: 26, paddingHorizontal: 16, paddingBottom: 24 },
  eyebrow: { fontSize: 11, fontFamily: F[800], letterSpacing: 0.44, textTransform: 'uppercase', color: C.orange, marginBottom: 8 },
  h1: { fontSize: 34, lineHeight: 36.7, fontFamily: F[800], color: C.white, letterSpacing: -0.68, marginBottom: 12 },
  sub: { fontSize: 13.5, lineHeight: 17.5, color: 'rgba(255,255,255,0.85)', maxWidth: 320, marginBottom: 16, fontFamily: F[400] },
  trust: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  trustItem: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 6, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,0.22)' },
  trustText: { color: C.white, fontSize: 10.5, lineHeight: 13.6, fontFamily: F[500], textAlign: 'center' },

  seo: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40, gap: 14 },
  seoCard: { backgroundColor: C.white, borderWidth: 1, borderColor: C.border, borderRadius: 14, paddingVertical: 18, paddingHorizontal: 16, ...shadow },
  h2: { fontSize: 18, fontFamily: F[800], color: C.heading, letterSpacing: -0.18, marginBottom: 10 },
  p: { fontSize: 14, lineHeight: 24.5, color: C.spec, fontFamily: F[400] },
  ctas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  seoBtn: { height: 42, paddingHorizontal: 20, borderRadius: 50, backgroundColor: C.orange, justifyContent: 'center' },
  ghost: { backgroundColor: C.white, borderWidth: 1.5, borderColor: C.orange },
  seoBtnText: { color: C.white, fontSize: 13, fontFamily: F[700] },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  link: { backgroundColor: C.light, borderWidth: 1, borderColor: C.border, borderRadius: 50, paddingVertical: 7, paddingHorizontal: 14 },
  linkText: { fontSize: 13, fontFamily: F[600], color: C.text },
  linkN: { color: C.gray, fontFamily: F[500] },
  faq: { borderTopWidth: 1, borderTopColor: C.border, paddingVertical: 14 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  summaryText: { flex: 1, fontSize: 15, fontFamily: F[700], color: C.text },
  plus: { color: C.orange, fontSize: 20, lineHeight: 20, fontFamily: F[600] },

  footer: { backgroundColor: C.dark, paddingTop: 28, paddingHorizontal: 24 },
  footerText: { color: 'rgba(255,255,255,0.4)', textAlign: 'center', fontSize: 13, lineHeight: 19, fontFamily: F[400] },
  footerLink: { color: 'rgba(255,255,255,0.6)', fontFamily: F[700] },
  socials: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14, marginBottom: 6 },
  social: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
});
