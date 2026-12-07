import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Validation from './LoginValidation';
import axios from 'axios';
import './Style.css';
import { getRolePath } from './roleRoutes';
import logo from './images/ncdms_logo.png';

function Login() {
    const [values, setValues] = useState({
        identifier: '',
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
        
        if(validationErrors.identifier || validationErrors.password) {
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await axios.post('http://localhost:8081/login', values);
            const user = response.data.user;
            const rolePath = getRolePath(user?.role);

            if(!rolePath) {
                setFormError('This account has an unsupported role. Please contact your administrator.');
                return;
            }
            if(!response.data.token) {
                setFormError('Unable to start a secure session. Please try again.');
                return;
            }

            sessionStorage.setItem('ncdmsUser', JSON.stringify(user));
            sessionStorage.setItem('ncdmsToken', response.data.token);
            if (response.data.expiresAt) {
                sessionStorage.setItem('ncdmsExpiresAt', String(response.data.expiresAt));
            } else {
                sessionStorage.removeItem('ncdmsExpiresAt');
            }
            navigate(rolePath);
        } catch (error) {
            setFormError(error.response?.data?.message || 'Unable to sign in. Please try again.');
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

        {/* Login Card */}
        <div className="ncdms-login-card">
            <h2 className="ncdms-card-heading">Sign In</h2>
            
            <form action="" onSubmit={handleSubmit} className="ncdms-login-form">
                
                {/* Account Field */}
                <div className="ncdms-form-group">
                    <label htmlFor="identifier" className="ncdms-form-label">Email or username</label>
                    <div className="ncdms-input-wrapper">
                        <input 
                          type="text" 
                          placeholder='Enter email or username' 
                          name='identifier'
                          id='identifier'
                          autoComplete='username'
                          value={values.identifier}
                          onChange={handleInput} 
                          className="ncdms-form-input"
                        />
                    </div>
                    {errors.identifier && <span className="ncdms-error-text">{errors.identifier}</span>}
                </div>

                {/* Password Field */}
                <div className="ncdms-form-group">
                    <div className="ncdms-password-header">
                      <label htmlFor="password" className="ncdms-form-label">Password</label>
                    </div>
                    <div className="ncdms-input-wrapper">
                        <input 
                          type="password" 
                          placeholder='Enter Password' 
                          name='password'
                          id='password'
                          autoComplete='current-password'
                          value={values.password}
                          onChange={handleInput} 
                          className="ncdms-form-input"
                        />
                    </div>
                    {errors.password && <span className="ncdms-error-text">{errors.password}</span>}
                </div>

                {/* Submit Button */}
                {formError && <p className="ncdms-error-text" role="alert">{formError}</p>}
                <button type="submit" className="ncdms-submit-btn" disabled={isSubmitting}>
                  {isSubmitting ? 'Signing In…' : 'Log In'}
                </button>
            </form>

            {/* Footer Links & Usage Policy */}
            <div className="ncdms-card-footer">
                <p className="ncdms-policy-text">You agree to our usage policy</p>
                <Link to="/signup" className="ncdms-create-account-link">Create Account</Link>
            </div>
        </div>
    </div>
  )
}

export default Login