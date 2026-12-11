import { useResponsive } from '../../lib/responsive';
import { AppScrollView, AuroraBg, GhostButton, GlassCard, PageHeader } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

export default function AdminMoreScreen({ navigation }) {
  const r = useResponsive();

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView keyboardShouldPersistTaps="always" contentContainerStyle={r.scrollContentStyle()}>
        <PageHeader title="More" subtitle="Management tools and reports." />

        <GlassCard style={{ gap: 8 }}>
          <GhostButton title="Insights & Plan" icon="trending-up-outline" onPress={() => navigation.navigate('Predictions')} />
          <GhostButton title="Offers" icon="pricetags-outline" onPress={() => navigation.navigate('Offers')} />
          <GhostButton title="Waiters & PINs" icon="people-outline" onPress={() => navigation.navigate('ManageWaiters')} />
          <GhostButton title="Disputes" icon="shield-outline" onPress={() => navigation.navigate('Disputes')} />
          <GhostButton title="Menu Categories" icon="layers-outline" onPress={() => navigation.navigate('ManageCategories')} />
          <GhostButton title="Settings" icon="settings-outline" onPress={() => navigation.navigate('BillingSettings')} />
          <GhostButton title="Audit Log & Waiter Report" icon="search-outline" onPress={() => navigation.navigate('AuditLog')} />
        </GlassCard>
      </AppScrollView>
    </AuroraBg>
  );
}
