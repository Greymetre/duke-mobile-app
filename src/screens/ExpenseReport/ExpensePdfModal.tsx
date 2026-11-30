import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Dropdown } from 'react-native-element-dropdown';
import Toast from 'react-native-toast-message';
import AppText from '../../components/AppText/AppText';
import { ArrowDownIcon, CalenderIcon } from '../../assets/svgs/SvgsFile';
import { colors } from '../../utils/Colors';
import {
  downloadExpensePdf,
  getExpensePdfUsersApi,
} from '../../api/query/ExpenseApi';

type Props = {
  visible: boolean;
  onClose: () => void;
};

const toYMD = (date: Date | null) => {
  if (!date) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const toDisplay = (date: Date | null) => {
  if (!date) return 'dd-mm-yyyy';
  const [y, m, d] = toYMD(date).split('-');
  return `${d}-${m}-${y}`;
};

const ALL_VALUE = 'all';

/**
 * Same as CRM "Download Expense PDF" popup. The employee list only contains the
 * logged-in user and the users reporting to them (enforced again on the server).
 */
const ExpensePdfModal = ({ visible, onClose }: Props) => {
  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<string | number>(ALL_VALUE);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!visible || users.length) return;
    let cancelled = false;
    setUsersLoading(true);
    getExpensePdfUsersApi()
      .then(res => {
        if (cancelled) return;
        const list = Array.isArray(res?.data?.data) ? res.data.data : [];
        setUsers(list);
      })
      .catch(error => {
        console.log('Expense PDF users error:', error?.response || error);
        Toast.show({ type: 'error', text1: 'Unable to load employees' });
      })
      .finally(() => !cancelled && setUsersLoading(false));
    return () => {
      cancelled = true;
    };
  }, [visible, users.length]);

  const userOptions = useMemo(() => {
    const list = users.map((item: any) => ({
      label: `${item?.label || item?.name}${item?.is_self ? ' (Me)' : ''}`,
      value: item?.id,
    }));
    return list.length > 1
      ? [{ label: 'All Employees', value: ALL_VALUE }, ...list]
      : list;
  }, [users]);

  // Only one user (no reportees) → preselect self.
  useEffect(() => {
    if (users.length === 1) setSelectedUser(users[0].id);
  }, [users]);

  const resetAndClose = () => {
    if (downloading) return;
    setPicker(null);
    onClose();
  };

  const handleDateChange = (event: any, date?: Date) => {
    const which = picker;
    // Android dialog closes itself; iOS inline calendar closes once a day is tapped.
    setPicker(null);
    if (event?.type === 'dismissed' || !date) return;
    if (which === 'start') {
      setStartDate(date);
      if (endDate && endDate < date) setEndDate(null);
    } else if (which === 'end') {
      setEndDate(date);
    }
  };

  const handleDownload = async () => {
    if (!startDate || !endDate) {
      Toast.show({
        type: 'error',
        text1: 'Please select start date and end date',
      });
      return;
    }
    if (toYMD(endDate) < toYMD(startDate)) {
      Toast.show({ type: 'error', text1: 'End date must be after start date' });
      return;
    }

    try {
      setPicker(null);
      setDownloading(true);
      await downloadExpensePdf({
        user_id: selectedUser !== ALL_VALUE ? selectedUser : undefined,
        start_date: toYMD(startDate),
        end_date: toYMD(endDate),
      });
      Toast.show({
        type: 'success',
        text1: 'Downloaded Successfully',
        text2:
          Platform.OS === 'android'
            ? 'Saved in Downloads folder'
            : 'Saved in Files › On My iPhone › FieldKonnect-Duke',
      });
      setPicker(null);
      onClose();
    } catch (error: any) {
      console.log('Expense PDF download error:', error);
      Toast.show({
        type: 'error',
        text1: 'PDF Download Failed',
        text2: error?.message,
      });
    } finally {
      setDownloading(false);
    }
  };

  const renderDateField = (
    label: string,
    which: 'start' | 'end',
    value: Date | null,
  ) => (
    <View style={{ flex: 1 }}>
      <AppText
        size={13}
        color="#4A5568"
        family="InterSemiBold"
        style={styles.label}
      >
        {label}{' '}
        <AppText size={13} color="#D93025">
          *
        </AppText>
      </AppText>
      <Pressable
        style={[
          styles.field,
          styles.dateField,
          picker === which && styles.fieldActive,
        ]}
        onPress={() => setPicker(picker === which ? null : which)}
      >
        <AppText
          size={14}
          color={value ? '#202432' : '#9094A3'}
          family="InterMedium"
        >
          {toDisplay(value)}
        </AppText>
        <CalenderIcon size={16} color={colors.blue} />
      </Pressable>
    </View>
  );

  const pickerValue =
    (picker === 'start' ? startDate : endDate) || startDate || new Date();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={resetAndClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <AppText size={18} color="#202432" family="InterBold">
              Download Expense PDF
            </AppText>
            <Pressable hitSlop={10} onPress={resetAndClose}>
              <AppText size={22} color="#718096" family="InterBold">
                ×
              </AppText>
            </Pressable>
          </View>

          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            <AppText
              size={13}
              color="#4A5568"
              family="InterSemiBold"
              style={styles.label}
            >
              Employee
            </AppText>
            {usersLoading ? (
              <View style={[styles.field, { justifyContent: 'center' }]}>
                <ActivityIndicator size="small" color={colors.blue} />
              </View>
            ) : (
              <Dropdown
                style={styles.field}
                placeholderStyle={styles.dropdownText}
                selectedTextStyle={[styles.dropdownText, { color: '#202432' }]}
                inputSearchStyle={{ height: 40, fontSize: 14 }}
                data={userOptions}
                search
                searchPlaceholder="Search employee..."
                labelField="label"
                valueField="value"
                placeholder="Select Employee"
                value={selectedUser}
                onChange={item => setSelectedUser(item.value)}
                renderRightIcon={() => <ArrowDownIcon />}
              />
            )}

            <View style={styles.dateRow}>
              {renderDateField('Start Date', 'start', startDate)}
              {renderDateField('End Date', 'end', endDate)}
            </View>

            {picker && (
              <View
                style={
                  Platform.OS === 'ios' ? styles.inlineCalendar : undefined
                }
              >
                <DateTimePicker
                  value={pickerValue}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'inline' : 'default'}
                  themeVariant="light"
                  accentColor={colors.blue}
                  minimumDate={
                    picker === 'end' && startDate ? startDate : undefined
                  }
                  onChange={handleDateChange}
                />
              </View>
            )}
          </ScrollView>

          <View style={styles.actions}>
            <Pressable
              style={styles.cancelBtn}
              onPress={resetAndClose}
              disabled={downloading}
            >
              <AppText size={15} color={colors.blue} family="InterBold">
                Cancel
              </AppText>
            </Pressable>
            <Pressable
              style={[styles.downloadBtn, downloading && { opacity: 0.7 }]}
              onPress={handleDownload}
              disabled={downloading}
            >
              {downloading ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <AppText size={15} color={colors.white} family="InterBold">
                  Download PDF
                </AppText>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default ExpensePdfModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 25, 48, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 18,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  label: {
    marginBottom: 6,
  },
  field: {
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(203, 213, 224, 1)',
    backgroundColor: 'rgba(57, 82, 153, 0.07)',
    paddingHorizontal: 14,
  },
  fieldActive: {
    borderColor: colors.blue,
  },
  dropdownText: {
    color: '#718096',
    fontSize: 14,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineCalendar: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(203, 213, 224, 1)',
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
  },
  cancelBtn: {
    height: 46,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadBtn: {
    height: 46,
    minWidth: 150,
    paddingHorizontal: 20,
    borderRadius: 10,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
