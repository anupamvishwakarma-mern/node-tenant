/** Before 8.2.0, bulkWrite() (and in 7.x doc.deleteOne()) skip the plugin's filter and hit every tenant. */
export function assertMongooseVersion(version: string | undefined): void {
  if (!version) return; // a mocked mongoose
  const [major = 0, minor = 0] = version.split('.').map(Number);
  if (major < 8 || (major === 8 && minor < 2)) {
    throw new Error(
      `[tenant-mongoose] Mongoose ${version} is not safe with multi-tenancy: bulkWrite() can change every tenant's data. ` +
        'Install mongoose 8.2.0 or later.',
    );
  }
}
