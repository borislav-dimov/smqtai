import { BlurTargetView } from 'expo-blur';
import { Tabs } from 'expo-router/js-tabs';
import { createRef, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GlassTabBar } from '@/components/navigation/GlassTabBar';
import type { BlurTargetRef } from '@/components/ui/GlassSurface';
import { BudgetAlerts } from '@/features/budget/BudgetAlerts';
import { PermissionPrimer } from '@/features/permissions/PermissionPrimer';
import { RecapReminder } from '@/features/recap/RecapReminder';
import { DueExpenses } from '@/features/repeating/api';
import { useSplash } from '@/stores/splash';

// Android blurs a BlurTargetView that sits beside the glass, so each tab screen is one and the
// tab bar (a sibling of the screens) blurs whichever is focused.
const targets = new Map<string, BlurTargetRef>();
function targetFor(key: string): BlurTargetRef {
  let ref = targets.get(key);
  if (!ref) targets.set(key, (ref = createRef()));
  return ref;
}

function ScreenTarget({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  return (
    <BlurTargetView ref={targetFor(routeKey)} style={styles.fill}>
      {children}
    </BlurTargetView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

export default function TabsLayout() {
  const splashDone = useSplash((s) => s.phase === 'done');
  return (
    <>
    <Tabs
      screenOptions={{ headerShown: false }}
      screenLayout={({ children, route }) => <ScreenTarget routeKey={route.key}>{children}</ScreenTarget>}
      tabBar={(props) => (
        <GlassTabBar {...props} blurTarget={targetFor(props.state.routes[props.state.index]?.key ?? '')} />
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="receipts" />
      <Tabs.Screen name="scan" />
      <Tabs.Screen name="insights" />
      <Tabs.Screen name="profile" />
    </Tabs>
    {/* A popup would open on top of the splash. */}
    {splashDone && <PermissionPrimer />}
    <BudgetAlerts />
    <DueExpenses />
    <RecapReminder />
    </>
  );
}
