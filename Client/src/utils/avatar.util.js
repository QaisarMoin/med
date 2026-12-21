import Docmen from '../assets/Docmen.png';
import Docwomen from '../assets/Docwomen.png';
import Recmen from '../assets/Recmen.png';
import Recwomen from '../assets/Recwomen.png';
import { resolveProtectedFileUrl } from './fileUrl.util';

export const getUserAvatar = (user) => {
  if (!user) return Docmen; // Default fallback

  if (user.profile_picture) {
    return resolveProtectedFileUrl(user.profile_picture, user.file_tokens?.[user.profile_picture]);
  }

  const role = String(user.role || '').toLowerCase();
  const gender = String(user.gender || '').toLowerCase();
  
  const isFemale = gender === 'female' || gender === 'f';
  
  // Doctor or admin logic
  if (role === 'doctor' || role === 'admin') {
    return isFemale ? Docwomen : Docmen;
  }
  
  // Receptionist logic
  return isFemale ? Recwomen : Recmen;
};
