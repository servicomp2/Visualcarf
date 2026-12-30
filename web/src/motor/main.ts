import { mount } from 'svelte'
import '../nucleo/base.css'
import App from './App.svelte'

mount(App, { target: document.getElementById('app')! })
