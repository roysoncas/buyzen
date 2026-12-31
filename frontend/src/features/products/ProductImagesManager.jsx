import { useCallback, useEffect, useState } from 'react'
import { Star, Trash2, Upload } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, Skeleton } from '../../components/ui/FeedbackStates'
import { Field, Input, Select } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { logAdminActivity, removeAdminImage, uploadAdminImage } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'

export function ProductImagesManager({ product, variants = [], canWrite = false, onChanged }) {
  const toast = useToast()
  const [images, setImages] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [altText, setAltText] = useState('')
  const [variantId, setVariantId] = useState('')

  const loadImages = useCallback(async () => {
    if (!supabase || !product?.id) return
    setLoading(true)
    const { data, error } = await supabase
      .from('product_images')
      .select('*')
      .eq('product_id', product.id)
      .order('is_primary', { ascending: false })
      .order('display_order', { ascending: true })
    if (error) {
      toast.error(formatSupabaseError(error, 'Failed to load product images.'))
    } else {
      setImages(data || [])
    }
    setLoading(false)
  }, [product?.id, toast])

  useEffect(() => {
    void loadImages()
  }, [loadImages])

  const handleUpload = async (event) => {
    const files = Array.from(event.target.files || [])
    if (files.length === 0) return
    setUploading(true)
    try {
      const hasPrimary = images.some((img) => img.is_primary)
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]
        const { storagePath, publicUrl } = await uploadAdminImage(
          'product-images',
          product.id,
          file,
        )
        const payload = {
          product_id: product.id,
          variant_id: variantId || null,
          storage_path: storagePath,
          public_url: publicUrl,
          alt_text: altText.trim() || `${product.name} image ${images.length + i + 1}`,
          is_primary: !hasPrimary && i === 0,
          display_order: images.length + i,
        }
        const { error: insertErr } = await supabase.from('product_images').insert(payload)
        if (insertErr) {
          await removeAdminImage('product-images', storagePath)
          throw insertErr
        }
      }
      await logAdminActivity('product.images_uploaded', 'product', product.id, null, {
        count: files.length,
      })
      toast.success(`Uploaded ${files.length} image(s).`)
      setAltText('')
      await loadImages()
      onChanged?.()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Image upload failed.'))
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  const setAsPrimary = async (image) => {
    try {
      // Clear current primary first to satisfy unique partial index cleanly
      const { error: clearErr } = await supabase
        .from('product_images')
        .update({ is_primary: false })
        .eq('product_id', product.id)
        .eq('is_primary', true)
      if (clearErr) throw clearErr

      const { error: setErr } = await supabase
        .from('product_images')
        .update({ is_primary: true })
        .eq('id', image.id)
      if (setErr) throw setErr

      toast.success('Primary product image updated.')
      await loadImages()
      onChanged?.()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not set primary image.'))
    }
  }

  const updateMeta = async (image, patch) => {
    const { error } = await supabase.from('product_images').update(patch).eq('id', image.id)
    if (error) {
      toast.error(formatSupabaseError(error, 'Failed to update image metadata.'))
    } else {
      toast.success('Image details saved.')
      await loadImages()
    }
  }

  const handleDelete = async (image) => {
    if (!window.confirm('Delete this product image from storage and database?')) return
    try {
      const { error } = await supabase.from('product_images').delete().eq('id', image.id)
      if (error) throw error
      if (image.storage_path) {
        await removeAdminImage('product-images', image.storage_path)
      }
      await logAdminActivity('product.image_deleted', 'product_image', image.id, image, null)
      toast.success('Image removed.')
      await loadImages()
      onChanged?.()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not remove image.'))
    }
  }

  return (
    <div className="space-y-5">
      {canWrite && (
        <Card className="bg-[var(--color-surface-subtle)] p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Alt Text (Accessible description)" htmlFor="img-alt">
              <Input
                id="img-alt"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder={`e.g. ${product.name} front angle`}
              />
            </Field>
            <Field label="Assign to Variant (Optional)" htmlFor="img-variant">
              <Select
                id="img-variant"
                value={variantId}
                onChange={(e) => setVariantId(e.target.value)}
              >
                <option value="">All / Main Product</option>
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.variant_name} ({v.sku})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end">
              <label className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[var(--color-brand-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--color-brand-hover)]">
                <Upload className="h-4 w-4" aria-hidden="true" />
                {uploading ? 'Uploading…' : 'Upload Images (JPEG/PNG/WebP)'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : images.length === 0 ? (
        <EmptyState
          title="No images uploaded yet"
          description="Upload studio product images (max 5 MB each). The first image is automatically marked as Primary."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {images.map((img) => (
            <Card key={img.id} className="overflow-hidden">
              <div className="relative flex h-40 items-center justify-center bg-[var(--color-studio-bay)] p-3">
                <img
                  src={img.public_url}
                  alt={img.alt_text || product.name}
                  className="max-h-full max-w-full object-contain mix-blend-multiply"
                />
                {img.is_primary && (
                  <Badge tone="brand" className="absolute top-2 left-2">
                    Primary
                  </Badge>
                )}
              </div>
              <div className="space-y-2 border-t border-[var(--color-border)] p-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <Input
                      aria-label="Image alt text"
                      defaultValue={img.alt_text}
                      disabled={!canWrite}
                      onBlur={(e) => {
                        if (e.target.value !== img.alt_text) {
                          void updateMeta(img, { alt_text: e.target.value })
                        }
                      }}
                      placeholder="Alt text"
                      className="min-h-8 text-xs"
                    />
                  </div>
                  <Input
                    aria-label="Display order"
                    type="number"
                    defaultValue={img.display_order}
                    disabled={!canWrite}
                    onBlur={(e) => {
                      const nextOrder = Number(e.target.value) || 0
                      if (nextOrder !== img.display_order) {
                        void updateMeta(img, { display_order: nextOrder })
                      }
                    }}
                    className="min-h-8 text-xs"
                  />
                </div>
                {canWrite && (
                  <div className="flex items-center justify-between pt-1">
                    {!img.is_primary ? (
                      <Button variant="secondary" size="sm" onClick={() => setAsPrimary(img)}>
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        Set Primary
                      </Button>
                    ) : (
                      <span className="text-xs font-semibold text-[var(--color-brand-primary)]">
                        Main gallery image
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(img)}
                      aria-label="Delete image"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
