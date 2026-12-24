'use client'

// React and MUI Imports
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'

// Third-party Imports
import { useFormik } from 'formik'
import * as yup from 'yup'

// Types
import type { Category } from '@/types/apps/categoryTypes'

// Custom Components
import CustomTextField from '@core/components/mui/TextField'
import { RequiredLabel } from '@/components/RequierdLabel'

// Props for the unified form remain the same
type CategoryFormProps = {
  mode: 'add' | 'edit'
  category?: Category // Optional: only needed for 'edit' mode
  onSave: (data: Category | Omit<Category, 'id'>) => void
  onCancel: () => void
}

// Validation schema using Yup
const validationSchema = yup.object({
  name: yup.string().trim().required('Category Name is required'),
  description: yup.string().trim().required('Description is required'),
  status: yup.string().oneOf(['active', 'inactive']).required('Status is required'),
  vatRate: yup.number().min(0, 'VAT rate must be 0 or more').optional()
})

const CategoryForm = ({ mode, category, onSave, onCancel }: CategoryFormProps) => {
  // useFormik hook to manage form state, validation, and submission
  const formik = useFormik({
    // Initial values are determined by the mode ('add' or 'edit')
    initialValues: {
      name: category?.name || '',
      description: category?.description || '',
      status: category?.status || 'active',
      vatRate: category?.vatRate || undefined,
      nlName: category?.nameTranslations?.nl || '',
      nlDescription: category?.descriptionTranslations?.nl || ''
    },
    validationSchema: validationSchema,

    // This is crucial for allowing the form to re-initialize with new props
    enableReinitialize: true,
    onSubmit: values => {
      // Multi-language: base text is the default locale (en), NL is optional.
      const { nlName, nlDescription, ...rest } = values

      const nameTranslations: Record<string, string> = { en: values.name }

      if (nlName.trim()) nameTranslations.nl = nlName.trim()

      const descriptionTranslations: Record<string, string> = { en: values.description }

      if (nlDescription.trim()) descriptionTranslations.nl = nlDescription.trim()

      const data = { ...rest, nameTranslations, descriptionTranslations }

      // On submission, call the onSave prop with the correct data structure
      if (mode === 'edit' && category) {
        // In edit mode, we merge the original category data (like the ID) with the new form values
        onSave({ ...category, ...data })
      } else {
        // In add mode, we just pass the new form values
        onSave(data)
      }
    }
  })

  const isEditMode = mode === 'edit'
  const submitButtonText = isEditMode ? 'Save Changes' : 'Submit'

  return (
    <form onSubmit={formik.handleSubmit} className='flex flex-col gap-4'>
      <CustomTextField
        fullWidth
        name='name'
        label={<RequiredLabel label='Category Name' isRequired={true} />}
        placeholder='Enter category name'
        value={formik.values.name}
        onChange={formik.handleChange}
        onBlur={formik.handleBlur} 
        error={formik.touched.name && Boolean(formik.errors.name)}
        helperText={formik.touched.name && formik.errors.name}
      />

      <CustomTextField
        fullWidth
        name='description'
        label={<RequiredLabel label='Description' isRequired={true} />}
        multiline
        rows={4}
        placeholder='Enter category description'
        value={formik.values.description}
        onChange={formik.handleChange}
        onBlur={formik.handleBlur}
        error={formik.touched.description && Boolean(formik.errors.description)}
        helperText={formik.touched.description && formik.errors.description}
      />

      <CustomTextField
        fullWidth
        name='nlName'
        label='Name (NL)'
        placeholder='Voorgerechten'
        value={formik.values.nlName}
        onChange={formik.handleChange}
        onBlur={formik.handleBlur}
        helperText='Optional Dutch translation — empty means no Dutch name'
      />

      <CustomTextField
        fullWidth
        name='nlDescription'
        label='Description (NL)'
        multiline
        rows={2}
        placeholder='Nederlandse beschrijving'
        value={formik.values.nlDescription}
        onChange={formik.handleChange}
        onBlur={formik.handleBlur}
        helperText='Optional Dutch translation — English comes from Description above'
      />

      <CustomTextField
        select
        fullWidth
        name='status'
        label={<RequiredLabel label='Status' isRequired={true} />}
        value={formik.values.status}
        onChange={formik.handleChange}
        onBlur={formik.handleBlur}
        error={formik.touched.status && Boolean(formik.errors.status)}
        helperText={formik.touched.status && formik.errors.status}
      >
        <MenuItem value='active'>Active</MenuItem>
        <MenuItem value='inactive'>Inactive</MenuItem>
      </CustomTextField>

      <CustomTextField
        fullWidth
        name='vatRate'
        type='number'
        label='VAT Rate (%)'
        placeholder='12'
        value={formik.values.vatRate ?? ''}
        onChange={e => formik.setFieldValue('vatRate', e.target.value === '' ? undefined : Number(e.target.value))}
        onBlur={formik.handleBlur}
        error={formik.touched.vatRate && Boolean(formik.errors.vatRate)}
        helperText={formik.touched.vatRate && formik.errors.vatRate}
      />

      <Box className='flex gap-4'>
        <Button type='submit' variant='contained' disabled={formik.isSubmitting}>
          {submitButtonText}
        </Button>
        <Button type='button' variant='tonal' color='secondary' onClick={onCancel}>
          Cancel
        </Button>
      </Box>
    </form>
  )
}

export default CategoryForm
