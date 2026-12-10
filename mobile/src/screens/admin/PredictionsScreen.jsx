import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { staffApi } from '../../lib/api';
import { rupees } from '../../lib/format';
import { useTheme } from '../../context/ThemeContext';
import { FONTS } from '../../theme/tokens';
import { useResponsive } from '../../lib/responsive';
import { AppScrollView, AuroraBg, GhostButton, GlassCard, PageHeader } from '../../components/ui';
import StaffShellHeader from '../../components/StaffShellHeader';

const hourLabel = (hour) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
const itemLabel = (item) =>
  item.size && !item.name.toLowerCase().includes(item.size.toLowerCase()) ? `${item.name} (${item.size})` : item.name;

export default function PredictionsScreen({ navigation }) {
  const { theme } = useTheme();
  const r = useResponsive();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const [sales, insights] = await Promise.all([
        staffApi.get('/admin/predictions?days=90'),
        staffApi.get('/admin/insights?days=90'),
      ]);
      if (id === requestId.current) {
        setReport({ sales, insights, updated: new Date() });
      }
    } catch (e) {
      if (id === requestId.current) {
        setError(e.message || 'Could not load sales. Please try again.');
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => {
      requestId.current++;
    };
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const sales = report?.sales;
  const insights = report?.insights;
  const today = sales?.weekdays?.[sales?.meta?.todayWeekday];
  const plan = sales?.dailyPlan;
  const unavailable = insights?.menuHealth?.unavailableTopSellers || [];
  const combo = insights?.combos?.find((pair) => pair.count >= 3);
  const leakage = insights?.leakage || { escapedCount: 0, escapedValue: 0, voidedQty: 0, disputedQty: 0 };

  return (
    <AuroraBg>
      <StaffShellHeader navigation={navigation} />
      <AppScrollView
        keyboardShouldPersistTaps="always"
        contentContainerStyle={r.scrollContentStyle()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
      >
        <PageHeader
          title="Plan your business"
          subtitle="What to prepare, what sells well, and what needs your attention."
          right={<GhostButton small title={loading ? 'Updating…' : 'Refresh'} disabled={loading} onPress={load} />}
        />

        {error ? (
          <GlassCard borderColor={theme.roseBorder} style={{ backgroundColor: theme.roseBg, gap: 4 }}>
            <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.rose }}>
              {error}
              {report ? ' Showing the last loaded report.' : ''}
            </Text>
          </GlassCard>
        ) : null}

        {!report && loading ? (
          <GlassCard style={{ paddingVertical: 32, alignItems: 'center' }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 14, color: theme.contentMuted }}>Checking your sales…</Text>
          </GlassCard>
        ) : null}

        {report ? (
          <View style={{ gap: 14 }}>
            <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
              Uses the last 90 days automatically · Updated{' '}
              {report.updated.toLocaleTimeString('en-IN', {
                hour: 'numeric',
                minute: '2-digit',
                timeZone: 'Asia/Kolkata',
              })}{' '}
              IST
            </Text>

            {!sales?.meta?.hasEnoughData ? (
              <GlassCard style={{ gap: 6 }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>
                  Your sales report is getting started
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 20, color: theme.contentMuted }}>
                  Keep recording orders and closing paid bills. Your popular items and sales estimates will appear here automatically.
                </Text>
              </GlassCard>
            ) : null}

            <GlassCard style={{ gap: 6 }}>
              <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>
                Today’s plan · {today?.name}
              </Text>
              <Text style={{ fontFamily: FONTS.sans, fontSize: 13.5, lineHeight: 19, color: theme.contentMuted }}>
                {plan?.ready
                  ? `Based on ${plan.sampleDays} past ${today?.name}s at your bar. Recent weeks get more weight. Allow for bookings and local events; these are estimates.`
                  : `Keep recording paid bills. We need at least 3 past ${today?.name}s to make a daily plan.`}
              </Text>
            </GlassCard>

            {plan?.ready ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
                  <GlassCard style={{ width: r.colWidth(r.kpiColumns), gap: 6 }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.contentMuted }}>Customers today</Text>
                    <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 24, color: theme.content }}>
                      {plan.customers ? `About ${plan.customers.expected}` : 'Guest counts needed'}
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
                      {plan.customers
                        ? `Past ${today?.name}s had ${plan.customers.low}–${plan.customers.high} customers. Repeat visits count separately.`
                        : 'Record the number of guests when seating each group. Some past visits have no guest count.'}
                    </Text>
                  </GlassCard>

                  <GlassCard style={{ width: r.colWidth(r.kpiColumns), gap: 6 }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.contentMuted }}>Busiest hour</Text>
                    <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 22, color: theme.content }}>
                      {plan.peak ? `${hourLabel(plan.peak.hour)} – ${hourLabel((plan.peak.hour + 1) % 24)}` : 'Still learning'}
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
                      {plan.peak?.nextDay
                        ? 'After midnight, following today’s service. India time.'
                        : 'India time. Based on when the most tables were occupied on matching days.'}
                    </Text>
                  </GlassCard>

                  <GlassCard style={{ width: r.colWidth(r.kpiColumns), gap: 6 }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.contentMuted }}>
                      Tables to keep ready
                    </Text>
                    <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 24, color: theme.content }}>
                      {plan.peak ? `About ${plan.peak.tables}` : 'Still learning'}
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
                      Needed at the same time during the rush. You have {plan.availableTables} active tables.
                    </Text>
                    {plan.peak?.tables > plan.availableTables ? (
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 12.5, color: theme.amber }}>
                        Expected need is above your current table count. Plan seating and waiting times.
                      </Text>
                    ) : null}
                  </GlassCard>

                  <GlassCard style={{ width: r.colWidth(r.kpiColumns), gap: 6 }}>
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.contentMuted }}>
                      Waiters for the rush
                    </Text>
                    <Text style={{ fontFamily: FONTS.displayExtra, fontSize: 24, color: theme.content }}>
                      {plan.peak ? `${plan.peak.waiters} ready` : 'Still learning'}
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
                      Starting guide: 1 waiter for every {plan.tablesPerWaiter} busy tables. Add help for large groups or slower service.
                    </Text>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                      {plan.availableWaiters} active waiter accounts. Check who is on shift.
                    </Text>
                  </GlassCard>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
                  {[
                    ['Drinks likely to sell today', plan.drinks || []],
                    ['Food likely to sell today', plan.food || []],
                  ].map(([title, products]) => (
                    <GlassCard key={title} style={{ width: r.colWidth(r.twoColOnTablet), gap: 10 }}>
                      <View style={{ gap: 2 }}>
                        <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>{title}</Text>
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                          Expected orders for the full day, in the menu size shown.
                        </Text>
                      </View>
                      {products.length > 0 ? (
                        <View style={{ borderTopWidth: 1, borderTopColor: theme.line }}>
                          {products.map((item) => (
                            <View
                              key={item.menuItemId}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: 10,
                                paddingVertical: 10,
                                borderBottomWidth: 1,
                                borderBottomColor: theme.line,
                              }}
                            >
                              <View style={{ flex: 1, gap: 2 }}>
                                <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 14, color: theme.content }}>
                                  {itemLabel(item)}
                                </Text>
                                {!item.active ? (
                                  <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 12, color: theme.amber }}>
                                    Unavailable — check before service
                                  </Text>
                                ) : null}
                              </View>
                              <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.content }}>
                                About {item.qty}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                          Not enough orders on matching days to suggest quantities yet.
                        </Text>
                      )}
                    </GlassCard>
                  ))}
                </View>

                {plan.foodGroups?.length > 0 ? (
                  <GlassCard style={{ gap: 10 }}>
                    <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>
                      Kitchen preparation
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {plan.foodGroups.map((group) => (
                        <View key={group.name} style={{ borderRadius: 14, backgroundColor: theme.surfaceSoft, paddingHorizontal: 12, paddingVertical: 9 }}>
                          <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content }}>
                            <Text style={{ fontFamily: FONTS.sansBold }}>{group.name}</Text> · About {group.qty} servings
                          </Text>
                        </View>
                      ))}
                    </View>
                    <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
                      These totals include the food listed above. Use your recipes to work out ingredients. Check existing stock and prepare in batches.
                    </Text>
                  </GlassCard>
                ) : null}

                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentSubtle }}>
                  Quantities are expected sales, not extra stock to buy. This plan uses recorded paid visits on matching days; days without records are not included.
                </Text>
              </>
            ) : null}

            <GlassCard style={{ gap: 10 }}>
              <View style={{ gap: 3 }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>
                  Regular customers likely to visit today
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 18, color: theme.contentMuted }}>
                  Visited on at least 3 of the last 5 {today?.name}s, including one of the last two. These are possible visits, not bookings. They are not extra customers to add to today’s estimate.
                </Text>
              </View>

              {plan?.regularCustomers?.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: r.gap }}>
                  {plan.regularCustomers.map((customer) => (
                    <View
                      key={customer.id}
                      style={{
                        width: r.colWidth(r.twoColOnTablet),
                        borderRadius: 16,
                        backgroundColor: theme.surfaceSoft,
                        padding: 14,
                        gap: 6,
                      }}
                    >
                      <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16, color: theme.content }}>{customer.name}</Text>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12, color: theme.contentSubtle }}>
                        Phone ending {customer.phoneLast4}
                      </Text>
                      <Text style={{ fontFamily: FONTS.sansSemi, fontSize: 13.5, color: theme.content, marginTop: 2 }}>
                        Visited {customer.visitedDays} of the last {customer.comparedDays} {today?.name}s
                      </Text>
                      <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                        {customer.arrivalHour !== null
                          ? `Usually arrives ${hourLabel(customer.arrivalHour)} – ${hourLabel((customer.arrivalHour + 1) % 24)} IST`
                          : 'Arrival time varies'}
                      </Text>
                      {customer.usualGroupSize !== null ? (
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                          Usually a group of {customer.usualGroupSize}, including this guest
                        </Text>
                      ) : null}
                      {customer.favouriteOrders?.length > 0 ? (
                        <Text style={{ fontFamily: FONTS.sans, fontSize: 12.5, color: theme.contentMuted }}>
                          Their group often orders: {customer.favouriteOrders.map(itemLabel).join(', ')}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                  No regular visit pattern found yet. Record the guest’s phone number when seating a group to recognise repeat visits.
                </Text>
              )}
            </GlassCard>

            <GlassCard style={{ gap: 12 }}>
              <View style={{ gap: 2 }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>
                  Needs your attention
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                  From the last 90 days.
                </Text>
              </View>

              {leakage.escapedCount > 0 ? (
                <View
                  style={{
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: theme.amberBorder,
                    backgroundColor: theme.amberBg,
                    padding: 14,
                    gap: 6,
                  }}
                >
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
                    {leakage.escapedCount} bills marked “left without paying” · {rupees(leakage.escapedValue)}
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                    Review these bills and check whether payment has been collected.
                  </Text>
                  <Pressable
                    onPress={() => navigation.navigate('ManagerTabs', { screen: 'Sessions' })}
                    style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
                  >
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.amber, textDecorationLine: 'underline' }}>
                      Check bills →
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {unavailable.length > 0 ? (
                <View style={{ borderRadius: 16, backgroundColor: theme.surfaceSoft, padding: 14, gap: 6 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
                    Previously sold items are unavailable
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                    Check stock and update the menu if these can be served again.
                  </Text>
                  <View style={{ gap: 4, marginTop: 2 }}>
                    {unavailable.slice(0, 5).map((item) => (
                      <Text key={item.id} style={{ fontFamily: FONTS.sansMedium, fontSize: 13, color: theme.content }}>
                        • {itemLabel(item)} · {item.qtySold} sold
                      </Text>
                    ))}
                  </View>
                  <Pressable
                    onPress={() => navigation.navigate('ManagerTabs', { screen: 'ManageMenu' })}
                    style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
                  >
                    <Text style={{ fontFamily: FONTS.sansBold, fontSize: 13.5, color: theme.accent, textDecorationLine: 'underline' }}>
                      Update menu →
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {leakage.voidedQty > 0 || leakage.disputedQty > 0 ? (
                <View style={{ borderRadius: 16, backgroundColor: theme.surfaceSoft, padding: 14, gap: 4 }}>
                  <Text style={{ fontFamily: FONTS.sansBold, fontSize: 14.5, color: theme.content }}>
                    {leakage.voidedQty} cancelled items · {leakage.disputedQty} items questioned by customers
                  </Text>
                  <Text style={{ fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: theme.contentMuted }}>
                    Review the reasons with your team. These counts do not automatically mean money was lost.
                  </Text>
                </View>
              ) : null}

              {!leakage.escapedCount && !unavailable.length && !leakage.voidedQty && !leakage.disputedQty ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="checkmark-circle-outline" size={18} color={theme.mint} />
                  <Text style={{ fontFamily: FONTS.sansMedium, fontSize: 13.5, color: theme.contentMuted, flex: 1 }}>
                    No unpaid-bill, unavailable-item or order issues found in this report.
                  </Text>
                </View>
              ) : null}
            </GlassCard>

            {combo ? (
              <GlassCard style={{ gap: 8 }}>
                <Text style={{ fontFamily: FONTS.displayBold, fontSize: 18, color: theme.content }}>
                  One suggestion for your waiters
                </Text>
                <Text style={{ fontFamily: FONTS.sansBold, fontSize: 16.5, color: theme.accent }}>
                  Suggest {combo.foodName} with {combo.drinkName}.
                </Text>
                <Text style={{ fontFamily: FONTS.sans, fontSize: 13, color: theme.contentMuted }}>
                  Guests ordered these together on {combo.count} visits in the last 90 days.
                </Text>
              </GlassCard>
            ) : null}
          </View>
        ) : null}
      </AppScrollView>
    </AuroraBg>
  );
}
