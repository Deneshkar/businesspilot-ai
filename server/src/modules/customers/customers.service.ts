
import Customer from '../../models/Customer'

import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from './customers.validation'

// Create customer
export const createCustomer = async (
  businessId: string,
  input: CreateCustomerInput
) => {
  return Customer.create({
    ...input,
    businessId,
  })
}

// Get all customers
export const getCustomers = async (
  businessId: string,
  search?: string
) => {
  const filter: Record<string, unknown> = {
    businessId,
    isActive: true,
  }

  if (search) {
    const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

    filter.$or = [
      { name: { $regex: safeSearch, $options: 'i' } },
      { email: { $regex: safeSearch, $options: 'i' } },
      { phone: { $regex: safeSearch, $options: 'i' } },
    ]
  }

  return Customer.find(filter).sort({ createdAt: -1 })
}

// Update customer
export const updateCustomer = async (
  businessId: string,
  customerId: string,
  input: UpdateCustomerInput
) => {
  return Customer.findOneAndUpdate(
    {
      _id: customerId,
      businessId,
      isActive: true,
    },
    {
      $set: input,
    },
    {
      new: true,
      runValidators: true,
    }
  )
}

// Delete customer (soft delete)
export const deleteCustomer = async (
  businessId: string,
  customerId: string
) => {
  return Customer.findOneAndUpdate(
    {
      _id: customerId,
      businessId,
      isActive: true,
    },
    {
      $set: {
        isActive: false,
      },
    },
    {
      new: true,
    }
  )
}
