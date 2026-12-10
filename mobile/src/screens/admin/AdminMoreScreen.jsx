import { useState } from 'react';
import { View } from 'react-native';
import { useStaff } from '../../context/StaffContext';
import { useTheme } from '../../context/ThemeContext';
import { useResponsive } from '../../lib/responsive';
import { AppScrollView, AuroraBg, GhostButton, GlassCard, PageHeader } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';
import ChangePinSheet from '../../components/ChangePinSheet';

export default function AdminMoreScreen({ navigation }) {
  const { isDark, toggleTheme } = useTheme();
  const r = useResponsive();
  const { staff, site, logout } = useStaff();
  const [pinOpen, setPinOpen] = useState(false);
  const pinLabel = site?.passwordLogin && staff?.role === 'MANAGER' ? 'Change password' : 'Change PIN';

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView keyboardShouldPersistTaps="always" contentContainerStyle={r.scrollContentStyle()}>
        <PageHeader title="More" subtitle="Management tools and account settings." />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
        <GlassCard style={{ width: r.colWidth(r.twoColOnTablet), gap: 10 }}>
          <GhostButton title="Insights & Plan" icon="trending-up-outline" onPress={() => navigation.navigate('Predictions')} />
          <GhostButton title="Offers" icon="pricetags-outline" onPress={() => navigation.navigate('Offers')} />
          <GhostButton title="Waiters & PINs" icon="people-outline" onPress={() => navigation.navigate('ManageWaiters')} />
          <GhostButton title="Disputes" icon="shield-outline" onPress={() => navigation.navigate('Disputes')} />
          <GhostButton title="Menu Categories" icon="layers-outline" onPress={() => navigation.navigate('ManageCategories')} />
          <GhostButton title="Settings" icon="settings-outline" onPress={() => navigation.navigate('BillingSettings')} />
          <GhostButton title="Audit Log & Waiter Report" icon="search-outline" onPress={() => navigation.navigate('AuditLog')} />
        </GlassCard>

        <GlassCard style={{ width: r.colWidth(r.twoColOnTablet), gap: 10 }}>
          <GhostButton
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            icon={isDark ? 'sunny-outline' : 'moon-outline'}
            onPress={toggleTheme}
          />
          <GhostButton title={pinLabel} icon="key-outline" onPress={() => setPinOpen(true)} />
          <GhostButton danger title="Logout" icon="log-out-outline" onPress={logout} />
        </GlassCard>
        </View>
      </AppScrollView>

      <ChangePinSheet open={pinOpen} onClose={() => setPinOpen(false)} />
    </AuroraBg>
  );
}
