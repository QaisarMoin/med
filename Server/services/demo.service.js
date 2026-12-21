const { executeQuery } = require('../config/db');

const saveDemoRequest = async (demoData) => {
  const { fullName, email, company, companySize, message } = demoData;
  const query = `
    INSERT INTO demo_requests (full_name, email, clinic_name, team_size, message)
    VALUES (?, ?, ?, ?, ?)
  `;
  const params = [fullName, email, company, companySize || null, message || null];
  
  try {
    const result = await executeQuery(query, params);
    return { id: result.insertId, ...demoData };
  } catch (error) {
    console.error('Error in saveDemoRequest service:', error);
    throw error;
  }
};

module.exports = {
  saveDemoRequest
};
