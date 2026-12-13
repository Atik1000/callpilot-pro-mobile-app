import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { authHeaders, mediaUrl } from './api';

/**
 * Opens a private attachment (guide section 12): downloaded with the same
 * auth/business headers into the app cache, then shown with the system
 * viewer / share sheet. The URL is never made public or given a token.
 */
export async function openPrivateFile(downloadUrl: string, filename: string): Promise<void> {
  const url = mediaUrl(downloadUrl);
  if (Platform.OS === 'web') {
    const response = await fetch(url, { headers: authHeaders() });
    if (!response.ok) throw new Error(response.status === 404 ? 'This file is no longer available.' : 'The file could not be opened.');
    const blob = await response.blob();
    window.open(URL.createObjectURL(blob), '_blank', 'noopener');
    return;
  }
  const folder = new Directory(Paths.cache, 'attachments');
  if (!folder.exists) folder.create({ intermediates: true });
  const safeName = filename.replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'attachment';
  const target = new File(folder, safeName);
  const file = await File.downloadFileAsync(url, target, { headers: authHeaders(), idempotent: true });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Opening files is not available on this device.');
  await Sharing.shareAsync(file.uri, { dialogTitle: filename });
}
