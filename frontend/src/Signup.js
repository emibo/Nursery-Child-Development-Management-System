import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Validation from './SignupValidation';
import axios from 'axios'
import './Style.css';
import logo from './images/ncdms_logo.png';

function Signup() {
    const [values, setValues] = useState({
        name: '',
        email: '',
        password: ''
    })
    const navigate = useNavigate();
    const [errors, setErrors] = useState({})
    const [formError, setFormError] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    
    const handleInput = (event) => {
        setValues(prev => ({...prev, [event.target.name]: event.target.value}))
    }

    const handleSubmit = async (event) => {
        event.preventDefault();
        
        const validationErrors = Validation(values);
        setErrors(validationErrors);
        setFormError('');

        if(validationErrors.name || validationErrors.email || validationErrors.password) {
            return;
        }

        setIsSubmitting(true);
        try {
            await axios.post('http://localhost:8081/signup', values);
            navigate('/');
        } catch (error) {
            setFormError(error.response?.data?.message || 'Unable to create your account. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    }

  return (
    <div className="ncdms-login-container">

        {/* Brand Header */}
        <div className="ncdms-brand-header">
            <img src={logo} alt="NCDMS Nurture Logo" className="ncdms-brand-logo" />
            <div className="ncdms-brand-copy">
                <p className="ncdms-product-name">NCDMS</p>
                <p className="ncdms-product-caption">Early Years Development &amp; Care</p>
            </div>
        </div>

        {/* Signup Card */}
        <div className="ncdms-login-card">
            <h2 className="ncdms-card-heading">Create Account</h2>
            
            <form action="" onSubmit={handleSubmit} className="ncdms-login-form">
                {/* Name Field */}
                <div className="ncdms-form-group">
                    <label htmlFor="name" className="ncdms-form-label">Name</label>
                    <div className="ncdms-input-wrapper">
                        <input 
                            type="text" 
                            placeholder='Enter Name' 
                            name='name'
                            id='name'
                            autoComplete='name'
                            value={values.name}
                            onChange={handleInput} 
                            className="ncdms-form-input"
                        />
                    </div>
                    {errors.name && <span className="ncdms-error-text">{errors.name}</span>}
                </div>

                {/* Email Field */}
                <div className="ncdms-form-group">
                    <label htmlFor="email" className="ncdms-form-label">Email</label>
                    <div className="ncdms-input-wrapper">
                        <input 
                            type="email" 
                            placeholder='Enter Email' 
                            name='email'
                            id='email'
                            autoComplete='email'
                            value={values.email}
                            onChange={handleInput} 
                            className="ncdms-form-input"
                        />
                    </div>
                    {errors.email && <span className="ncdms-error-text">{errors.email}</span>}
                </div>

                {/* Password Field */}
                <div className="ncdms-form-group">
                    <label htmlFor="password" className="ncdms-form-label">Password</label>
                    <div className="ncdms-input-wrapper">
                        <input 
                            type="password" 
                            placeholder='Enter Password' 
                            name='password'
                            id='password'
                            autoComplete='new-password'
                            value={values.password}
                            onChange={handleInput} 
                            className="ncdms-form-input"
                        />
                    </div>
                    {errors.password && <span className="ncdms-error-text">{errors.password}</span>}
                </div>

                {formError && <p className="ncdms-error-text" role="alert">{formError}</p>}
                <button type='submit' className='ncdms-submit-btn' disabled={isSubmitting}>
                    {isSubmitting ? 'Creating Account…' : 'Sign Up'}
                </button>
            </form>

            {/* Footer */}
            <div className="ncdms-card-footer">
                <p className="ncdms-policy-text">New accounts are registered as Parent.</p>
                <p className="ncdms-policy-text">You agree to our usage policy</p>
                <Link to="/" className="ncdms-create-account-link">Log In</Link>
            </div>
        </div>
    </div>
  )
}

export default Signup