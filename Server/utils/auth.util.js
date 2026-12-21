'use strict';

/**
 * Returns a list of accessible modules based on the user's role.
 * @param {string} role - User role (doctor, receptionist, admin)
 * @returns {string[]} - Array of module identifiers
 */
const getAccessibleModules = (role) => {
  const normalizedRole = role?.toLowerCase();
  
  if (normalizedRole === 'receptionist') {
    return ['new_consultation', 'patient_records'];
  }
  
  if (normalizedRole === 'admin') {
    // Clinic admins get all access
    return ['new_consultation', 'doctor_assistant', 'register_doctor', 'register_receptionist', 'patient_records'];
  }
  
  // Default to doctor access
  return ['new_consultation', 'doctor_assistant', 'register_receptionist', 'patient_records'];
};

/**
 * Formats the user object for API responses by removing sensitive data 
 * and attaching additional metadata like accessible modules.
 * @param {object} user - The raw user object from the database
 * @returns {object} - The formatted user object
 */
const formatUserResponse = (user) => {
  if (!user) return null;
  
  const { password, ...userWithoutPassword } = user;
  
  return {
    ...userWithoutPassword,
    accessible_modules: getAccessibleModules(user.role)
  };
};

module.exports = {
  getAccessibleModules,
  formatUserResponse
};
