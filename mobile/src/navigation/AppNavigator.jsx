import Ionicons from '@expo/vector-icons/Ionicons';
import { DefaultTheme, DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStaff } from '../context/StaffContext';
import { useTheme } from '../context/ThemeContext';
import { FONTS } from '../theme/tokens';
import { useResponsive } from '../lib/responsive';

import LoginScreen from '../screens/auth/LoginScreen';
import TablesScreen from '../screens/waiter/TablesScreen';
import BookingOrderScreen from '../screens/waiter/BookingOrderScreen';
import DashboardScreen from '../screens/admin/DashboardScreen';
import PredictionsScreen from '../screens/admin/PredictionsScreen';
import ManageTablesScreen from '../screens/admin/ManageTablesScreen';
import ManageMenuScreen from '../screens/admin/ManageMenuScreen';
import ManageCategoriesScreen from '../screens/admin/ManageCategoriesScreen';
import ManageWaitersScreen from '../screens/admin/ManageWaitersScreen';
import SessionsScreen from '../screens/admin/SessionsScreen';
import DisputesScreen from '../screens/admin/DisputesScreen';
import OffersScreen from '../screens/admin/OffersScreen';
import AuditLogScreen from '../screens/admin/AuditLogScreen';
import BillingSettingsScreen from '../screens/admin/BillingSettingsScreen';
import AdminMoreScreen from '../screens/admin/AdminMoreScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function ManagerTabs() {
  const { theme } = useTheme();
  const r = useResponsive();
  const insets = r.insets;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.isDark ? '#C4B5FD' : '#5B21B6',
        tabBarInactiveTintColor: theme.contentMuted,
        tabBarLabelStyle: { fontFamily: FONTS.sansBold, fontSize: r.isCompact ? 10 : r.isTablet ? 12 : 11 },
        tabBarItemStyle: r.isTablet ? { maxWidth: 160 } : undefined,
        tabBarStyle: {
          backgroundColor: theme.glassStrong,
          borderTopColor: theme.glassStrongBorder,
          borderTopWidth: 1,
          height: (r.isLandscape ? 52 : 60) + insets.bottom,
          paddingBottom: Math.max(insets.bottom, r.isLandscape ? 4 : 8),
          paddingTop: r.isLandscape ? 4 : 6,
          paddingHorizontal: r.isTablet ? Math.max((r.width - 760) / 2, 16) : 0,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({ color, size }) => <Ionicons name="bar-chart-outline" size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="ManageTables"
        component={ManageTablesScreen}
        options={{
          tabBarLabel: 'Tables',
          tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="ManageMenu"
        component={ManageMenuScreen}
        options={{
          tabBarLabel: 'Menu',
          tabBarIcon: ({ color, size }) => <Ionicons name="restaurant-outline" size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="Sessions"
        component={SessionsScreen}
        options={{
          tabBarLabel: 'Sales',
          tabBarIcon: ({ color, size }) => <Ionicons name="receipt-outline" size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="AdminMore"
        component={AdminMoreScreen}
        options={{
          tabBarLabel: 'More',
          tabBarIcon: ({ color, size }) => <Ionicons name="menu-outline" size={size - 2} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { ready, staff } = useStaff();
  const { theme } = useTheme();
  if (!ready) return null;

  const baseTheme = theme.isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    dark: theme.isDark,
    colors: {
      ...baseTheme.colors,
      primary: theme.accentSolid,
      background: theme.ink,
      card: theme.glassStrong,
      text: theme.content,
      border: theme.glassStrongBorder,
      notification: theme.accentSolid,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {!staff ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : staff.role === 'MANAGER' ? (
          <>
            <Stack.Screen name="ManagerTabs" component={ManagerTabs} />
            <Stack.Screen name="Predictions" component={PredictionsScreen} />
            <Stack.Screen name="ManageWaiters" component={ManageWaitersScreen} />
            <Stack.Screen name="ManageCategories" component={ManageCategoriesScreen} />
            <Stack.Screen name="Offers" component={OffersScreen} />
            <Stack.Screen name="Disputes" component={DisputesScreen} />
            <Stack.Screen name="BillingSettings" component={BillingSettingsScreen} />
            <Stack.Screen name="AuditLog" component={AuditLogScreen} />
          </>
        ) : (
          <>
            <Stack.Screen name="Tables" component={TablesScreen} />
            <Stack.Screen name="BookingOrder" component={BookingOrderScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
