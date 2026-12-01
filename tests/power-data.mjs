export const state = { calls: [], pages: [], createError: null, updateError: null, deleteError: null, executeError: null }

export function getClient() {
  return {
    async executeAsync(request) {
      state.calls.push({ operation: 'execute', ...request.connectorOperation })
      if (state.executeError) return { success: false, error: state.executeError }
      return { success: true, data: {} }
    },
    async createRecordAsync(table, record) {
      state.calls.push({ operation: 'create', table, record })
      if (state.createError) return { success: false, error: state.createError }
      const primaryKeys = {
        dredz_clients: 'dredz_clientid',
        dredz_products: 'dredz_productid',
        dredz_ideas: 'dredz_ideaid',
        dredz_tasktemplates: 'dredz_tasktemplateid',
        systemusers: 'systemuserid',
        dredz_activities: 'dredz_activityid',
      }
      return { success: true, data: { ...record, ...(primaryKeys[table] ? { [primaryKeys[table]]: '66666666-6666-6666-6666-666666666666' } : {}) } }
    },
    async updateRecordAsync(table, id, record) {
      state.calls.push({ operation: 'update', table, id, record })
      if (state.updateError) return { success: false, error: state.updateError }
      const primaryKeys = {
        dredz_clients: 'dredz_clientid',
        dredz_products: 'dredz_productid',
        dredz_ideas: 'dredz_ideaid',
        dredz_tasktemplates: 'dredz_tasktemplateid',
      }
      return { success: true, data: { ...record, ...(primaryKeys[table] ? { [primaryKeys[table]]: id } : {}) } }
    },
    async deleteRecordAsync(table, id) {
      state.calls.push({ operation: 'delete', table, id })
      if (state.deleteError) return { success: false, error: state.deleteError }
      return { success: true, data: undefined }
    },
    async retrieveMultipleRecordsAsync(table, options) {
      state.calls.push({ operation: 'getAll', table, options })
      return state.pages.shift() ?? { success: true, data: [] }
    },
    async uploadFileToRecord(table, id, columnName, fileName) {
      state.calls.push({ operation: 'upload', table, id, columnName, fileName })
      return { success: true, data: undefined }
    },
    async downloadFileFromRecord(table, id, columnName) {
      state.calls.push({ operation: 'download', table, id, columnName })
      return { success: true, data: new Uint8Array() }
    },
  }
}
