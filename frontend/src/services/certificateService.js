const CERTIFICATE_STORAGE_KEY = "greenLightDrivers.certificates";

function readCertificates() {
  try {
    return JSON.parse(localStorage.getItem(CERTIFICATE_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function writeCertificates(certificates) {
  localStorage.setItem(CERTIFICATE_STORAGE_KEY, JSON.stringify(certificates));
  return certificates;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("The certificate PDF could not be read."));
    reader.readAsDataURL(file);
  });
}

export function getCertificates() {
  return readCertificates();
}

export async function saveCertificate({ file, ...certificate }) {
  if (!file || (file.type && file.type !== "application/pdf")) {
    throw new Error("Choose a PDF certificate file.");
  }

  const storedCertificate = {
    ...certificate,
    id: certificate.id || Date.now(),
    fileName: file.name,
    fileType: file.type || "application/pdf",
    fileData: await fileToDataUrl(file),
    status: "Available",
    uploadedAt: new Date().toISOString(),
  };
  const certificates = readCertificates();
  const matchingIndex = certificates.findIndex(
    (item) =>
      String(item.studentId) === String(storedCertificate.studentId) &&
      String(item.classId) === String(storedCertificate.classId)
  );

  if (matchingIndex >= 0) certificates[matchingIndex] = storedCertificate;
  else certificates.unshift(storedCertificate);

  writeCertificates(certificates);
  return storedCertificate;
}

export function deleteCertificatesForStudent(studentId) {
  return writeCertificates(
    readCertificates().filter((item) => String(item.studentId) !== String(studentId))
  );
}
