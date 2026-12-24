'use client'
import { useEffect, useState } from 'react'

import Image from 'next/image'

import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import Divider from '@mui/material/Divider'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import ListItemText from '@mui/material/ListItemText'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import { styled } from '@mui/material/styles'
import { useDropzone } from 'react-dropzone'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'react-toastify'

import { post, postFormData } from '@/services/apiService'
import { formatMoney } from '@/utils/formatMoney'
import { categoriesEndpoints } from '@/services/endpoints/category'
import { menuEndpoints } from '@/services/endpoints/menu'
import type { MenuItems as MenuItemType } from '@/types/apps/menuTypes'
import { getImageUrl } from '@/utils/getImageUrl'
import CustomTextField from '@core/components/mui/TextField'

type Props = {
  open: boolean
  handleClose: () => void
  itemToEdit?: MenuItemType | null
  refetchData: () => void
}

type FormValidateType = {
  id: number
  name: string
  description: string
  price: number
  tag: string
  offer: string
  status: boolean
  categoryId: number[]
  vatRate: number
  priority: number
  nlName: string
  nlDescription: string
  usdPrice: string
}

type CategoryOption = {
  id: number
  name: string
  vatRate?: number
}

const Dropzone = styled('div')(({ theme }) => ({
  border: `2px dashed ${theme.palette.divider}`,
  padding: theme.spacing(6),
  borderRadius: theme.shape.borderRadius,
  textAlign: 'center',
  cursor: 'pointer',
  '&:hover': {
    borderColor: theme.palette.primary.main
  }
}))

// 2-decimal rounding so item price + VAT always equals the total exactly
const round2 = (value: number) => Math.round(value * 100) / 100

// Derives the excl-VAT item price from an incl-VAT total (2 decimals)
const priceFromTotal = (total: number, vatRate: number) =>
  round2(vatRate > 0 ? total / (1 + vatRate / 100) : total)

const AddMenuItemDrawer = (props: Props) => {
  const { open, handleClose, itemToEdit, refetchData } = props

  const [files, setFiles] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [categoryIds, setCategoryIds] = useState<CategoryOption[]>([])
  const [nextPriority, setNextPriority] = useState(1)

  const {
    control,
    setValue,
    watch,
    reset: resetForm,
    handleSubmit,
    formState: { errors }
  } = useForm<FormValidateType>({
    defaultValues: {
      id: 0,
      name: '',
      description: '',
      price: 0,
      tag: '',
      offer: '0',
      status: true,
      categoryId: [],
      vatRate: 12,
      priority: 1,
      nlName: '',
      nlDescription: '',
      usdPrice: ''
    }
  })

  const uploadImageToServer = async (file: File): Promise<string | null> => {
    const formData = new FormData()

    formData.append('menuImage', file)

    try {
      const result = await postFormData(menuEndpoints.uploadMenuImage, formData) as {
        status: string
        message?: string
        data?: { imagePath: string }
      }

      if (result.status === 'success' && result.data?.imagePath) {
        return result.data.imagePath
      }

      toast.error(result.message || 'Failed to upload image')

      return null
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to upload image'

      toast.error(message)

      return null
    }
  }

  const { getRootProps, getInputProps } = useDropzone({
    accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp'] },
    onDrop: async (acceptedFiles: File[]) => {
      setUploading(true)

      for (const file of acceptedFiles) {
        const imagePath = await uploadImageToServer(file)

        if (imagePath) {
          setFiles(prev => [...prev, imagePath])
        }
      }

      setUploading(false)
    }
  })

  useEffect(() => {
    getCategoryDropdown(1)

    // Ask the API for the next sequential number (2 items -> 3) instead of
    // using the old 999999 "put me last" placeholder.
    const fetchNextPriority = async () => {
      try {
        const result = await post(menuEndpoints.nextPriority, { restaurantId: [1] }) as {
          status: string
          data?: { priority?: number }
        }

        if (result.status === 'success' && typeof result.data?.priority === 'number') {
          const priority = result.data.priority

          setNextPriority(priority)

          // New items (and legacy items still on 999999) get the next number.
          if (!itemToEdit || (itemToEdit.priority ?? 0) >= 999999) {
            setValue('priority', priority)
          }
        }
      } catch (error) {
        console.error('Failed to fetch next priority:', error)
      }
    }

    fetchNextPriority()

    if (itemToEdit) {
      const editPriority =
        itemToEdit.priority != null && itemToEdit.priority < 999999
          ? itemToEdit.priority
          : nextPriority

      resetForm({
        id: itemToEdit.id || 0,
        name: itemToEdit.name || '',
        description: itemToEdit.description || '',
        price: itemToEdit.price || 0,
        tag: itemToEdit.tag || '',
        offer: itemToEdit.offer || '0',
        status: itemToEdit.status ?? true,
        categoryId: itemToEdit.categories?.map(c => c.id) || [],
        vatRate: itemToEdit.vatRate || 12,
        priority: editPriority,
        nlName: itemToEdit.nameTranslations?.nl || '',
        nlDescription: itemToEdit.descriptionTranslations?.nl || '',
        usdPrice: itemToEdit.prices?.usd != null ? String(itemToEdit.prices.usd) : ''
      })

      const existingImages = (itemToEdit.menuImages || []).map(img => {
        if (typeof img === 'string' && !img.startsWith('/uploads/')) {
          return `/uploads/menu/${img}`
        }

        return typeof img === 'string' ? img : ''
      }).filter(Boolean)

      setFiles(existingImages)
      setTotalPriceInput(round2(itemToEdit.price * (1 + (itemToEdit.vatRate || 12) / 100)))
    } else {
      resetForm()
      setValue('priority', nextPriority)
      setFiles([])
      setTotalPriceInput(0)
    }
  }, [itemToEdit, open, resetForm, setValue])

  const handleRemoveFile = (fileToRemove: string) => {
    setFiles(prevFiles => prevFiles.filter(file => file !== fileToRemove))
  }

  const [totalPriceInput, setTotalPriceInput] = useState<number>(0)
  const watchedVatRate = watch('vatRate')

  // Live breakdown: item price + VAT = total price (all 2 decimals)
  const displayTotal = round2(totalPriceInput)
  const computedPrice = totalPriceInput > 0 ? priceFromTotal(displayTotal, watchedVatRate || 0) : 0
  const vatAmount = round2(displayTotal - computedPrice)

  const handleTotalPriceChange = (value: number) => {
    setTotalPriceInput(value)

    if (value > 0) {
      setValue('price', priceFromTotal(round2(value), watchedVatRate || 0))
    }
  }

  const renderFilePreview = (file: string) => {
    const src = getImageUrl(file)

    return (
      <div key={file} className='relative m-2'>
        <Image src={src} alt='preview' width={100} height={100} style={{ borderRadius: '8px', objectFit: 'cover' }} />
        <IconButton
          size='small'
          onClick={() => handleRemoveFile(file)}
          className='absolute top-0 right-0 bg-white rounded-full p-1 shadow-md'
          style={{ transform: 'translate(50%, -50%)' }}
        >
          <i className='tabler-x text-sm' />
        </IconButton>
      </div>
    )
  }

  const getCategoryDropdown = async (restaurantId: number) => {
    try {
      const resp = await post(categoriesEndpoints.categoryDropdown, { restaurantId: [restaurantId] }) as {
        status: string
        data?: CategoryOption[]
      }

      if (resp.status === 'success' && Array.isArray(resp.data)) {
        setCategoryIds(resp.data)
      } else {
        setCategoryIds([])
      }
    } catch (error) {
      console.error('Failed to fetch categories:', error)
      setCategoryIds([])
    }
  }

  const onSubmit = async (data: FormValidateType) => {
    setLoading(true)

    // Multi-language: base text is the default locale (en); NL is optional.
    const nameTranslations: Record<string, string> = { en: data.name }

    if (data.nlName.trim()) nameTranslations.nl = data.nlName.trim()

    const descriptionTranslations: Record<string, string> = { en: data.description }

    if (data.nlDescription.trim()) descriptionTranslations.nl = data.nlDescription.trim()

    // Multi-currency: EUR is the default currency (equals the base price),
    // USD is an explicit override — empty means "fall back to base price".
    const prices: Record<string, number> = { eur: Number(data.price) || 0 }

    if (data.usdPrice !== '' && !Number.isNaN(Number(data.usdPrice))) {
      prices.usd = Number(data.usdPrice)
    }

    const payload: Record<string, unknown> = {
      ...data,
      menuImages: files,
      restaurantId: [1],
      nameTranslations,
      descriptionTranslations,
      prices
    }

    // Strip the local-only form fields from the request body
    delete payload.nlName
    delete payload.nlDescription
    delete payload.usdPrice

    if (itemToEdit) {
      payload.menuItemId = itemToEdit.id
    }

    try {
      const result = await post(menuEndpoints.saveMenu, payload) as {
        status: string
        message?: string
      }

      if (result.status === 'success') {
        toast.success(itemToEdit ? 'Item updated successfully!' : 'Item added successfully!')
        refetchData()
        handleClose()
      } else {
        toast.error(result.message || 'An error occurred.')
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'An unexpected error occurred.'

      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    handleClose()
    setFiles([])
    setTotalPriceInput(0)
    resetForm({
      id: 0,
      name: '',
      description: '',
      price: 0,
      tag: '',
      offer: '0',
      status: true,
      categoryId: [],
      vatRate: 12,
      priority: nextPriority,
      nlName: '',
      nlDescription: '',
      usdPrice: ''
    })
  }

  return (
    <Drawer
      open={open}
      anchor='right'
      variant='temporary'
      onClose={handleReset}
      ModalProps={{ keepMounted: true }}
      sx={{ '& .MuiDrawer-paper': { width: { xs: 300, sm: 480 } } }}
    >
      <div className='flex items-center justify-between plb-5 pli-6'>
        <Typography variant='h5'>{itemToEdit ? 'Edit Menu Item' : 'Add New Menu Item'}</Typography>
        <IconButton size='small' onClick={handleReset}>
          <i className='tabler-x text-2xl text-textPrimary' />
        </IconButton>
      </div>
      <Divider />
      <div className='p-6'>
        <form onSubmit={handleSubmit(onSubmit)} className='flex flex-col gap-6'>
          <Controller
            name='categoryId'
            control={control}
            rules={{ required: true, validate: (v: number[]) => v.length > 0 || 'At least one category required' }}
            render={({ field }) => (
              <CustomTextField
                select
                fullWidth
                label='Select Categories'
                value={field.value || []}
                onChange={e => {
                  const ids = e.target.value as unknown as number[]

                  field.onChange(ids)

                  if (ids.length > 0) {
                    const cat = categoryIds.find(c => c.id === ids[0])

                    if (cat?.vatRate != null) {
                      setValue('vatRate', cat.vatRate)

                      if (totalPriceInput > 0) {
                        setValue('price', priceFromTotal(round2(totalPriceInput), cat.vatRate))
                      }
                    }
                  }
                }}
                SelectProps={{
                  multiple: true,
                  renderValue: (selected: unknown) => {
                    const ids = selected as number[]

                    return ids.map(id => categoryIds.find(c => c.id === id)?.name).filter(Boolean).join(', ')
                  }
                }}
                {...(errors.categoryId && { error: true, helperText: 'At least one category required' })}
              >
                {categoryIds.map(category => (
                  <MenuItem key={category.id} value={category.id}>
                    <Checkbox checked={(field.value || []).includes(category.id)} />
                    <ListItemText primary={category.name} />
                  </MenuItem>
                ))}
              </CustomTextField>
            )}
          />
          <Controller
            name='name'
            control={control}
            rules={{ required: true }}
            render={({ field }) => (
              <CustomTextField
                {...field}
                fullWidth
                label='Item Name'
                placeholder='Masala Dosa'
                {...(errors.name && { error: true, helperText: 'This field is required.' })}
              />
            )}
          />
          <Controller
            name='description'
            control={control}
            rules={{ required: true }}
            render={({ field }) => (
              <CustomTextField
                {...field}
                fullWidth
                multiline
                rows={2}
                label='Description'
                {...(errors.description && { error: true, helperText: 'This field is required.' })}
              />
            )}
          />
          <Controller
            name='price'
            control={control}
            rules={{ required: true, min: 0 }}
            render={({ field }) => (
              <CustomTextField
                {...field}
                fullWidth
                type='number'
                label='Item price'
                value={computedPrice > 0 ? computedPrice.toFixed(2) : (field.value || 0).toFixed(2)}
                InputProps={{ readOnly: true }}
                {...(errors.price && { error: true, helperText: 'Price must be a positive number.' })}
              />
            )}
          />
          <Controller
            name='vatRate'
            control={control}
            rules={{ required: true, min: 0 }}
            render={({ field }) => (
              <CustomTextField
                {...field}
                fullWidth
                type='number'
                label='VAT Rate (%)'
                placeholder='12'
                onChange={e => {
                  field.onChange(Number(e.target.value))

                  if (totalPriceInput > 0) {
                    setValue('price', priceFromTotal(round2(totalPriceInput), Number(e.target.value)))
                  }
                }}
                {...(errors.vatRate && { error: true, helperText: 'VAT rate must be 0 or more.' })}
              />
            )}
          />
          <CustomTextField
            fullWidth
            type='number'
            label='Total price'
            placeholder='0'
            value={totalPriceInput || ''}
            onChange={e => handleTotalPriceChange(Number(e.target.value))}
          />
          {totalPriceInput > 0 && (
            <Typography variant='body2' color='text.secondary'>
              {formatMoney(computedPrice)} + {watchedVatRate || 0}% VAT ({formatMoney(vatAmount)}) ={' '}
              {formatMoney(displayTotal)}
            </Typography>
          )}
          <Controller
            name='tag'
            control={control}
            render={({ field }) => <CustomTextField {...field} fullWidth label='Tag' placeholder="Chef's Special" />}
          />
          <Controller
            name='offer'
            control={control}
            rules={{ required: true, min: 0 }}
            render={({ field }) => <CustomTextField {...field} fullWidth label='Offer (%)' placeholder='15' />}
          />
          <Controller
            name='priority'
            control={control}
            rules={{ required: true, min: 1 }}
            render={({ field }) => (
              <CustomTextField
                {...field}
                fullWidth
                type='number'
                label='Priority'
                placeholder='1'
                helperText='1 = highest priority (shows first). If another item has the same priority, it moves down.'
                onChange={e => field.onChange(e.target.value === '' ? '' : Number(e.target.value))}
                {...(errors.priority && { error: true, helperText: 'Priority must be 1 or more.' })}
              />
            )}
          />
          
          <Controller
            name='status'
            control={control}
            rules={{ validate: value => value === true || value === false || 'Status is required' }}
            render={({ field }) => (
              <CustomTextField
                select
                fullWidth
                label='Select Status'
                value={field.value ? 'true' : 'false'}
                onChange={e => field.onChange(e.target.value === 'true')}
              >
                <MenuItem value='true'>Active</MenuItem>
                <MenuItem value='false'>Inactive</MenuItem>
              </CustomTextField>
            )}
          />
          <div>
            <Typography variant='body2' className='mb-2'>
              Menu Images
            </Typography>
            <Dropzone {...getRootProps()}>
              <input {...getInputProps()} />
              <Typography>
                {uploading ? 'Uploading...' : 'Drag & drop images here, or click to select files'}
              </Typography>
              <Typography variant='body2' color='text.secondary'>
                Supported: JPG, JPEG, PNG, WEBP (Max 5MB)
              </Typography>
            </Dropzone>
            {files.length > 0 && <div className='flex flex-wrap mt-4'>{files.map(renderFilePreview)}</div>}
          </div>

          <Divider />

          <div className='flex flex-col gap-4'>
            <Typography variant='subtitle2'>Translations (optional)</Typography>
            <Controller
              name='nlName'
              control={control}
              render={({ field }) => (
                <CustomTextField
                  {...field}
                  fullWidth
                  label='Name (NL)'
                  placeholder='Masala Dosa'
                  helperText='English name comes from the Item Name field above'
                />
              )}
            />
            <Controller
              name='nlDescription'
              control={control}
              render={({ field }) => (
                <CustomTextField
                  {...field}
                  fullWidth
                  label='Description (NL)'
                  placeholder='Krokante dosa'
                  helperText='English description is taken from the Description field above'
                />
              )}
            />
          </div>

          <Divider />

          <div className='flex flex-col gap-4'>
            <Typography variant='subtitle2'>Prices per currency</Typography>
            <div className='grid grid-cols-2 gap-4'>
              <CustomTextField
                fullWidth
                type='number'
                label='EUR (default)'
                value={computedPrice > 0 ? computedPrice.toFixed(2) : (watch('price') || 0).toFixed(2)}
                InputProps={{ readOnly: true }}
                helperText='From Total price above'
              />
              <Controller
                name='usdPrice'
                control={control}
                render={({ field }) => (
                  <CustomTextField
                    {...field}
                    fullWidth
                    type='number'
                    label='USD'
                    placeholder='10.25'
                    helperText='Empty = use base price'
                  />
                )}
              />
            </div>
          </div>

          <div className='flex items-center gap-4'>
            <Button variant='contained' type='submit' disabled={loading || uploading}>
              {loading ? 'Submitting...' : 'Submit'}
            </Button>
            <Button variant='tonal' color='error' type='reset' onClick={handleReset}>
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </Drawer>
  )
}

export default AddMenuItemDrawer
