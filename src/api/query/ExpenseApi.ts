import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import axiosClient, { BASE_URL } from '../AxiosClient';
import store from '../../components/redux/Store';
import axiosClientForm from '../AxiosForm';
import { API_ENDPOINT } from '../ApiUrls';

export type ExpenseListParams = {
  page?: number;
  pageSize?: number;
  start_date?: string;
  end_date?: string;
  expenses_type?: string | number;
  status?: string | number;
  user_id?: string | number;
  payroll_id?: string | number;
};

export const getExpenseTypesApi = (payrollId: string | number) =>
  axiosClient.post(API_ENDPOINT.GET_EXPENSES_TYPE, { payroll_id: payrollId });

export const getMyExpensesApi = (params: ExpenseListParams = {}) =>
  axiosClient.post(API_ENDPOINT.EXPENSE_LISTING, {
    pageSize: 100,
    ...params,
  });

export const getAllExpensesApi = (params: ExpenseListParams = {}) =>
  axiosClient.post(API_ENDPOINT.ALL_EXPENSE_LISTING, {
    pageSize: 100,
    ...params,
  });

export const getExpenseDetailsApi = (expenseId: string | number) =>
  axiosClient.post(API_ENDPOINT.EXPENSE_DETAILS, { expense_id: expenseId });

export const createExpenseApi = (payload: FormData) =>
  axiosClientForm.post(API_ENDPOINT.CREATE_EXPENSE, payload);

export const createMultipleExpenseApi = (payload: FormData) =>
  axiosClientForm.post(API_ENDPOINT.CREATE_MULTIPLE_EXPENSE, payload);

export const updateExpenseApi = (payload: FormData) =>
  axiosClientForm.post(API_ENDPOINT.UPDATE_EXPENSE, payload);

export const approveExpenseApi = (payload: {
  expense_id: string | number;
  approve_amnt: string | number;
  reasons?: string;
  reason?: string;
}) => axiosClient.post(API_ENDPOINT.APPROVE_EXPENSE, payload);

export const rejectExpenseApi = (payload: {
  expense_id: string | number;
  reasons: string;
  reason: string;
}) => axiosClient.post(API_ENDPOINT.REJECT_EXPENSE, payload);

/** Users whose expense PDF the logged-in user may download (self + reporting team). */
export const getExpensePdfUsersApi = () =>
  axiosClient.post(API_ENDPOINT.EXPENSE_PDF_USERS, {});

export type ExpensePdfParams = {
  user_id?: string | number;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
};

const readErrorMessage = async (path: string, fallback: string) => {
  try {
    const text = await ReactNativeBlobUtil.fs.readFile(path, 'utf8');
    const json = JSON.parse(text);
    const message = json?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (message && typeof message === 'object') {
      const first = Object.values(message).flat()[0];
      if (first) return String(first);
    }
  } catch {
    // body was not JSON
  }
  return fallback;
};

export type ExpensePdfResult = {
  /** Local file to show in the in-app viewer */
  viewPath: string;
  /** Where the user can find the file (Android: Downloads, iOS: app Documents) */
  savedPath: string;
  fileName: string;
};

/**
 * Downloads the same Expense Report PDF as the CRM.
 * Android: also copied to Downloads (visible in Downloads app + notification).
 * iOS: kept in app Documents; the caller shows it in-app and offers Share.
 */
export const downloadExpensePdf = async (params: ExpensePdfParams): Promise<ExpensePdfResult> => {
  const token = store.getState()?.auth?.token;
  if (!token) throw new Error('Session expired. Please login again.');

  const { fs } = ReactNativeBlobUtil;
  const fileName = `expense-report-${params.start_date}-to-${params.end_date}-${Date.now()}.pdf`;
  const tempPath = `${fs.dirs.CacheDir}/${fileName}`;

  const body: Record<string, any> = {
    start_date: params.start_date,
    end_date: params.end_date,
  };
  if (params.user_id) body.user_id = params.user_id;

  const res = await ReactNativeBlobUtil.config({ fileCache: true, path: tempPath }).fetch(
    'POST',
    `${BASE_URL}${API_ENDPOINT.EXPENSE_PDF_DOWNLOAD}`,
    {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    JSON.stringify(body),
  );

  const info = res.info();
  const headers: Record<string, string> = info?.headers || {};
  const contentType = String(
    headers['Content-Type'] || headers['content-type'] || '',
  ).toLowerCase();

  if (info?.status !== 200 || !contentType.includes('pdf')) {
    const message = await readErrorMessage(tempPath, 'Unable to download expense PDF.');
    await fs.unlink(tempPath).catch(() => {});
    throw new Error(message);
  }

  if (Platform.OS === 'android') {
    const destPath = `${fs.dirs.DownloadDir}/${fileName}`;
    try {
      await fs.cp(tempPath, destPath);
      await ReactNativeBlobUtil.android.addCompleteDownload({
        title: fileName,
        description: 'Expense report PDF downloaded',
        mime: 'application/pdf',
        path: destPath,
        showNotification: true,
      });
      await fs.unlink(tempPath).catch(() => {});
      return { viewPath: destPath, savedPath: destPath, fileName };
    } catch (error) {
      console.log('Expense PDF copy to Downloads failed:', error);
      return { viewPath: tempPath, savedPath: tempPath, fileName };
    }
  }

  const destPath = `${fs.dirs.DocumentDir}/${fileName}`;
  await fs.mv(tempPath, destPath);
  return { viewPath: destPath, savedPath: destPath, fileName };
};
